import { redirect } from "next/navigation";
import { isMockSms } from "@/server/sms";
import { ensureSetupCode, needsSetup } from "@/server/setup";
import { SetupWizard } from "./wizard";

export const metadata = { title: "Kurulum" };

export default async function SetupPage() {
  if (!(await needsSetup())) redirect("/login");
  await ensureSetupCode();
  return <SetupWizard smsMode={isMockSms() ? "mock" : "live"} />;
}
