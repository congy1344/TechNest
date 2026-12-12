import type { components } from "@/lib/api/schema";

export function SpecTable({ specs }: { specs: components["schemas"]["SpecResponse"][] }) {
  return (
    <dl className="overflow-hidden rounded-[4px] border border-border bg-card text-sm">
      {specs.map((spec) => (
        <div key={spec.key} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 border-b border-border px-4 py-3.5 last:border-b-0 odd:bg-secondary/50 md:px-6">
          <dt className="font-medium break-words text-muted-foreground">{spec.label}</dt>
          <dd className="font-mono font-medium break-words text-foreground">{spec.value}</dd>
        </div>
      ))}
    </dl>
  );
}
