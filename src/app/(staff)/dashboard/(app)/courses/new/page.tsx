import Link from "next/link";
import { requireStaff } from "@/server/auth";
import { courseFormOptions } from "@/server/panel/options";
import { OPS_ROLES } from "@/components/panel/nav";
import { PageHeader } from "@/components/panel/page-header";
import { CourseForm } from "../course-form";

export const metadata = { title: "Yeni kurs" };

export default async function NewCourse() {
  const user = await requireStaff(OPS_ROLES);
  const opts = await courseFormOptions(user);
  return (
    <div className="max-w-5xl">
      <Link href="/dashboard/courses" className="text-sm text-muted-foreground hover:text-foreground">Kurslar ve gruplar</Link>
      <PageHeader title="Yeni kurs" description="Kursu oluşturduktan sonra dönem için grup ekleyin." />
      <CourseForm {...opts} />
    </div>
  );
}
