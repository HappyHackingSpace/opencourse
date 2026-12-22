/**
 * Sends one test SMS through the configured provider, the same path the app uses, and logs it
 * in the SMS report. Usage: pnpm -s sms:test <mobile>
 */
import { normalizePhone } from "@/domain/phone";
import { sendSms } from "@/server/sms";

async function main() {
  const [phoneArg] = process.argv.slice(2);
  const phone = phoneArg ? normalizePhone(phoneArg) : null;
  if (!phone) throw new Error("Usage: pnpm -s sms:test <mobile 05XX XXX XX XX>");
  const row = await sendSms({
    phone,
    kind: "test",
    body: "Kurs sitesi test mesajı. Bu mesaja yanıt vermenize gerek yoktur.",
  });
  console.log(JSON.stringify({ provider: process.env.SMS_PROVIDER ?? "mock", status: row?.status, ref: row?.providerRef ?? null, error: row?.error ?? null }));
}

main().then(
  () => process.exit(0),
  (e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
