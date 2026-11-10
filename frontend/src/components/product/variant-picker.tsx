"use client";

import { attributeOptions, isCombinationAvailable, selectAttribute, type Variant } from "@/lib/catalog/variants";

const labels = new Map([["color", "Màu sắc"], ["storage", "Dung lượng"], ["ram", "RAM"]]);

export function VariantPicker({ variants, current, onSelect }: {
  variants: Variant[];
  current: Variant;
  onSelect: (variant: Variant) => void;
}) {
  return (
    <div className="space-y-6">
      {attributeOptions(variants).map(({ key, values }) => (
        <fieldset key={key}>
          <legend className="mb-3 text-sm font-medium">{labels.get(key) ?? key}</legend>
          <div className="flex flex-wrap gap-2">
            {values.map((value) => {
              const available = isCombinationAvailable(variants, current, key, value);
              const selected = current.attributes[key] === value;
              const outOfStock = available && selectAttribute(variants, current, key, value).stock === 0;

              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={selected}
                  aria-disabled={!available}
                  title={!available ? "Không có phiên bản này" : undefined}
                  onClick={() => onSelect(selectAttribute(variants, current, key, value))}
                  className={`flex min-h-11 min-w-11 items-center gap-2 rounded-full border px-4 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring ${selected ? "border-accent-foreground bg-accent text-accent-foreground" : "border-border bg-background hover:bg-muted"} ${available ? "" : "opacity-40"}`}
                >
                  {value}
                  {outOfStock && <span className="text-xs text-muted-foreground">Hết hàng</span>}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
