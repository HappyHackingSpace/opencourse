import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit, getStaff, scopeOf } from "@/server/auth";
import { OPS_ROLES } from "@/components/panel/nav";

const notFound = () => new Response("Not found", { status: 404 });

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getStaff();
  if (!user || !OPS_ROLES.includes(user.role)) return notFound();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return notFound();
  const [row] = await db
    .select({ doc: schema.applicationDocuments, directorateId: schema.courses.directorateId })
    .from(schema.applicationDocuments)
    .innerJoin(schema.applications, eq(schema.applications.id, schema.applicationDocuments.applicationId))
    .innerJoin(schema.groups, eq(schema.groups.id, schema.applications.groupId))
    .innerJoin(schema.courses, eq(schema.courses.id, schema.groups.courseId))
    .where(eq(schema.applicationDocuments.id, id));
  // Another directorate's document answers like a missing one, so ids cannot be probed.
  const scope = scopeOf(user);
  if (!row || (scope !== null && row.directorateId !== scope)) return notFound();
  await audit(user.id, "document.view", "application", row.doc.applicationId, undefined, { documentId: id });
  return new Response(new Uint8Array(row.doc.content), {
    headers: {
      "Content-Type": row.doc.type,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(row.doc.name)}`,
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
