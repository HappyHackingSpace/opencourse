"use server";
import { revalidatePath } from "next/cache";
import { audit, requireStaff } from "@/server/auth";
import {
  CANCEL_REASONS,
  RuleViolation,
  cancelApplication,
  drawLottery,
  enrollApplication,
  inviteApplication,
  makePrincipal,
} from "@/server/enrollment";
import { assertAppsInScope, loadGroupInScope, RULE_ERROR_TR } from "@/server/panel/scope";
import { OPS_ROLES } from "@/components/panel/nav";

export type BulkOp = "principal" | "invite" | "enroll" | "cancel";
export type ActionResult = { ok?: string; error?: string };

const OP_TR: Record<BulkOp, string> = {
  principal: "asil yapıldı",
  invite: "davet gönderildi",
  enroll: "kesin kaydı yapıldı",
  cancel: "iptal edildi",
};

export async function bulkAction(ids: number[], op: BulkOp, reason?: string): Promise<ActionResult> {
  const user = await requireStaff(OPS_ROLES);
  const clean = [...new Set(ids.map(Number).filter(Boolean))].slice(0, 500);
  if (!clean.length) return { error: "Önce başvuru seçin." };
  await assertAppsInScope(user, clean);
  if (op === "cancel" && !CANCEL_REASONS.includes(reason as (typeof CANCEL_REASONS)[number]))
    return { error: "İptal gerekçesi seçin." };

  let done = 0;
  const failed: string[] = [];
  for (const id of clean) {
    try {
      let changed = true;
      if (op === "principal") await makePrincipal(id);
      else if (op === "invite") changed = await inviteApplication(id);
      else if (op === "enroll") changed = await enrollApplication(id, user.id);
      else await cancelApplication(id, user.id, reason!);
      if (changed) {
        done++;
        await audit(user.id, `application_${op}`, "application", id, undefined, reason ? { reason } : undefined);
      }
    } catch (e) {
      failed.push(e instanceof RuleViolation ? e.errors.map((x) => RULE_ERROR_TR[x] ?? x).join(" ") : (e as Error).message);
    }
  }
  revalidatePath("/dashboard/applications");
  const skipped = clean.length - done - failed.length;
  const parts = [`${done} başvuru ${OP_TR[op]}.`];
  if (skipped) parts.push(`${skipped} başvuru bu işleme uygun durumda değildi.`);
  if (failed.length) return { error: [...parts, ...new Set(failed)].join(" ") };
  return { ok: parts.join(" ") };
}

export async function lotteryAction(groupId: number): Promise<ActionResult> {
  const user = await requireStaff(OPS_ROLES);
  await loadGroupInScope(user, groupId);
  try {
    const r = await drawLottery(groupId, user.id);
    await audit(user.id, "lottery_draw", "group", groupId, undefined, { winners: r.winners.length, total: r.total });
    revalidatePath("/dashboard/applications");
    return { ok: `Kura çekildi: ${r.total} başvurudan ${r.winners.length} kişi asil, diğerleri kura sırasıyla yedek.` };
  } catch (e) {
    if (e instanceof RuleViolation) return { error: e.errors.map((x) => RULE_ERROR_TR[x] ?? x).join(" ") };
    throw e;
  }
}
