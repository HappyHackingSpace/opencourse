import { cn } from "@/lib/utils";

export type Tone = "open" | "wait" | "closed" | "soon" | "grape" | "danger";

const TONES: Record<Tone, string> = {
  open: "bg-status-open-wash text-status-open ring-status-open/25",
  wait: "bg-status-wait-wash text-status-wait ring-status-wait/30",
  closed: "bg-status-closed-wash text-status-closed ring-status-closed/20",
  soon: "bg-status-soon-wash text-status-soon ring-status-soon/25",
  grape: "bg-grape-wash text-grape ring-grape/20",
  danger: "bg-red-50 text-red-800 ring-red-700/20",
};

/** Pill used for course and application states; the dot keeps the state readable without colour. */
export function StatusPill({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
        TONES[tone],
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

import type { ApplicationStatus } from "@/db/schema";

export const APP_TONE: Record<ApplicationStatus, Tone> = {
  pending: "grape",
  principal: "open",
  waitlist: "wait",
  invited: "soon",
  enrolled: "open",
  cancelled: "closed",
  rejected: "danger",
};

export const GROUP_TONE = { open: "open", waitlist: "wait", closed: "closed", soon: "soon" } as const;
