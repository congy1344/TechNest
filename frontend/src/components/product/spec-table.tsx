import type { components } from "@/lib/api/schema";

export function SpecTable({ specs }: { specs: components["schemas"]["SpecResponse"][] }) {
  return (
    <div className="surface-bezel">
      <dl className="overflow-hidden rounded-[22px] bg-card text-sm ring-1 ring-border/75">
        {specs.map((spec) => (
          <div key={spec.key} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 border-b border-border/60 px-4 py-3.5 last:border-b-0 odd:bg-secondary/45 md:px-6">
            <dt className="font-medium break-words text-muted-foreground">{spec.label}</dt>
            <dd className="font-mono font-medium break-words text-foreground">{spec.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
