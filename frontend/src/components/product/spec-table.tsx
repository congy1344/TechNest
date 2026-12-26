import type { components } from "@/lib/api/schema";

export function SpecTable({ specs }: { specs: components["schemas"]["SpecResponse"][] }) {
  return (
    <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-[18px] border border-border bg-border sm:grid-cols-2">
      {specs.map((spec, index) => (
        <div key={spec.key} className="bg-card px-5 py-4">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="font-mono text-[11px] font-normal tracking-[0.06em] uppercase break-words text-muted-foreground">
              {spec.label}
            </dt>
            <span aria-hidden="true" className="tnum shrink-0 font-mono text-[11px] text-muted-foreground/60">
              {String(index + 1).padStart(2, "0")}
            </span>
          </div>
          <dd className="tnum mt-1.5 text-sm font-medium break-words text-foreground">
            {spec.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
