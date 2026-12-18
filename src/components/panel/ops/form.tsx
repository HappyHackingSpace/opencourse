"use client";
import { startTransition, useEffect } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Field({
  label,
  htmlFor,
  hint,
  children,
  className,
}: {
  label: React.ReactNode;
  htmlFor?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function FormSection({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-x-8 gap-y-4 border-b py-6 last:border-b-0 lg:grid-cols-[14rem_1fr]">
      <div>
        <h2 className="font-heading text-[0.95rem] font-semibold">{title}</h2>
        {description && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      <div className="grid gap-4">{children}</div>
    </section>
  );
}

export function SubmitButton({ children, className, pending: busy, ...props }: React.ComponentProps<typeof Button> & { pending?: boolean }) {
  const status = useFormStatus();
  const pending = busy ?? status.pending;
  return (
    <Button type="submit" size="lg" disabled={pending} className={cn("h-10 px-4", className)} {...props}>
      {pending && <Loader2 className="animate-spin" />}
      {children}
    </Button>
  );
}

/** Shows server action results as toasts. */
export function useResultToast(state: { error?: string; ok?: string } | undefined) {
  useEffect(() => {
    if (state?.error) toast.error(state.error);
    else if (state?.ok) toast.success(state.ok);
  }, [state]);
}

export function Check({ name, label, defaultChecked, hint }: { name: string; label: React.ReactNode; defaultChecked?: boolean; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-4 accent-[var(--vine)]" />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

export const inputCls =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-card px-2.5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40";
export const textareaCls =
  "min-h-20 w-full rounded-lg border border-input bg-card px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40";

/**
 * React 19 resets a form after its action runs, which wipes what staff typed when the server rejects it.
 * Submitting through this handler keeps the fields; pair it with useActionState's pending flag.
 * Put `method="post"` on the form: a submit before hydration must never fall back to a GET that puts
 * the fields in the URL. Forms with passwords keep a plain `action={action}` instead.
 */
export function keepValuesOnSubmit(action: (fd: FormData) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
}
