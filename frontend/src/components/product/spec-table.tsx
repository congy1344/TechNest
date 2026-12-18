import type { components } from "@/lib/api/schema";

export function SpecTable({ specs }: { specs: components["schemas"]["SpecResponse"][] }) {
  return (
    <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-[18px] border border-border bg-border sm:grid-cols-2">
      {specs.map((spec) => (
        <div key={spec.key} className="bg-card px-5 py-4">
          <dt className="text-xs font-normal break-words text-muted-foreground">
            {spec.label}
          </dt>
          <dd className="mt-1 text-sm font-medium break-words text-foreground">
            {spec.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
