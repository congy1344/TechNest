import type { components } from "@/lib/api/schema";

export function SpecTable({ specs }: { specs: components["schemas"]["SpecResponse"][] }) {
  return (
    <dl className="overflow-hidden rounded-2xl border text-sm">
      {specs.map((spec) => (
        <div key={spec.key} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 px-4 py-4 odd:bg-muted md:px-6">
          <dt className="break-words text-muted-foreground">{spec.label}</dt>
          <dd className="font-mono break-words">{spec.value}</dd>
        </div>
      ))}
    </dl>
  );
}
