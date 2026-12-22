"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

/** Term switcher that keeps other query params. */
export function TermSelect({ terms, value }: { terms: { id: number; name: string }[]; value?: number }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  return (
    <NativeSelect
      aria-label="Dönem"
      value={value ? String(value) : ""}
      className="min-w-56"
      onChange={(e) => {
        const q = new URLSearchParams(sp.toString());
        q.set("term", e.target.value);
        q.delete("group");
        router.push(`${path}?${q.toString()}`);
      }}
    >
      {terms.map((t) => (
        <NativeSelectOption key={t.id} value={t.id}>
          {t.name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
