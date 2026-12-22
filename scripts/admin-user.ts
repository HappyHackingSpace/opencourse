/**
 * Creates or updates a system administrator (role admin), e.g. the IT department's owner account.
 *
 *   echo "<password>" | pnpm -s user:admin <username> <mobile> "<Full Name>"
 *
 * The password is read from stdin so it never appears in the process list or shell history.
 * Existing sessions of the account are revoked.
 */
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { db, schema } from "@/db";
import { normalizePhone } from "@/domain/phone";
import { hashPassword } from "@/server/password";

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of process.stdin) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString("utf8").split(/\r?\n/)[0] ?? "";
}

async function main() {
  const [username, phoneArg, fullName] = process.argv.slice(2);
  if (!username || !phoneArg || !fullName) throw new Error('Usage: pnpm -s user:admin <username> <mobile> "<Full Name>" < password-file');
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) throw new Error("Username: 3-40 characters, lowercase letters, digits, dot, dash, underscore.");
  const phone = normalizePhone(phoneArg);
  if (!phone) throw new Error("Mobile number is not valid (05XX XXX XX XX).");
  const password = await readStdin();
  if (password.length < 16) throw new Error("Password must be at least 16 characters (read from stdin).");

  await migrate(db, { migrationsFolder: "./drizzle" });
  const passwordHash = await hashPassword(password);
  const [existing] = await db.select().from(schema.users).where(eq(schema.users.username, username));

  if (existing) {
    await db
      .update(schema.users)
      .set({ role: "admin", directorateId: null, instructorId: null, fullName, phone, passwordHash, active: true })
      .where(eq(schema.users.id, existing.id));
    await db.delete(schema.sessions).where(eq(schema.sessions.userId, existing.id));
  } else {
    await db.insert(schema.users).values({ username, fullName, role: "admin", phone, passwordHash, active: true });
  }
  const [user] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, username));
  await db.insert(schema.auditLog).values({
    userId: null,
    action: existing ? "user_admin_cli_update" : "user_admin_cli_create",
    entity: "user",
    entityId: String(user.id),
    newValue: JSON.stringify({ username, fullName, role: "admin" }),
    ip: "cli",
  });
  console.log(`${existing ? "Updated" : "Created"} admin account "${username}".`);
}

main().then(
  () => process.exit(0),
  (e: Error) => {
    console.error(e.message);
    process.exit(1);
  },
);
