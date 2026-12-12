"use client";

import { attributeOptions, isCombinationAvailable, selectAttribute, type Variant } from "@/lib/catalog/variants";

const labels = new Map([["color", "Màu sắc"], ["storage", "Dung lượng"], ["ram", "RAM"]]);

function colorSwatch(value: string): string | null {
  const normalized = value.trim().toLowerCase();
  if (normalized.includes("đen") || normalized.includes("black")) return "#18181B";
  if (normalized.includes("trắng") || normalized.includes("white")) return "#F8FAFC";
  if (normalized.includes("bạc") || normalized.includes("silver")) return "#D4D8DF";
  if (normalized.includes("xám") || normalized.includes("gray") || normalized.includes("grey")) return "#64748B";
  if (normalized.includes("titan tự nhiên") || normalized.includes("natural")) return "#BEB7AC";
  if (normalized.includes("titan")) return "#8E8B82";
  if (normalized.includes("xanh dương") || normalized.includes("xanh biển") || normalized.includes("blue")) return "#2563EB";
  if (normalized.includes("xanh lá") || normalized.includes("green")) return "#16A34A";
  if (normalized.includes("xanh")) return "#0EA5E9";
  if (normalized.includes("vàng đồng") || normalized.includes("đồng")) return "#B45309";
  if (normalized.includes("vàng") || normalized.includes("gold")) return "#EAB308";
  if (normalized.includes("hồng") || normalized.includes("pink")) return "#EC4899";
  if (normalized.includes("tím") || normalized.includes("purple")) return "#7C3AED";
  if (normalized.includes("đỏ") || normalized.includes("red")) return "#DC2626";
  if (normalized.includes("cam") || normalized.includes("orange")) return "#EA580C";
  return null;
}

export function VariantPicker({ variants, current, onSelect }: {
  variants: Variant[];
  current: Variant;
  onSelect: (variant: Variant) => void;
}) {
  return (
    <div className="space-y-5">
      {attributeOptions(variants).map(({ key, values }) => (
        <fieldset key={key}>
          <legend className="mb-2.5 text-sm font-semibold tracking-tight">{labels.get(key) ?? key}</legend>
          <div className="flex flex-wrap gap-2">
            {values.map((value) => {
              const available = isCombinationAvailable(variants, current, key, value);
              const selected = current.attributes[key] === value;
              const outOfStock = available && selectAttribute(variants, current, key, value).stock === 0;
              const swatch = key === "color" ? colorSwatch(value) : null;

              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={selected}
                  aria-disabled={!available}
                  title={!available ? "Không có phiên bản này" : undefined}
                  onClick={() => onSelect(selectAttribute(variants, current, key, value))}
                  className={`flex min-h-11 min-w-11 cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-(--ease-spring) active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring ${
                    selected
                      ? "border-accent-foreground bg-accent font-semibold text-accent-foreground shadow-2xs ring-1 ring-accent-foreground/25"
                      : "border-border bg-card text-foreground hover:border-foreground/25 hover:bg-secondary/50"
                  } ${available ? "" : "border-dashed opacity-45"}`}
                >
                  {swatch && (
                    <span
                      aria-hidden="true"
                      className="size-3.5 shrink-0 rounded-full ring-1 ring-black/20 dark:ring-white/25"
                      style={{ backgroundColor: swatch }}
                    />
                  )}
                  <span>{value}</span>
                  {outOfStock && (
                    <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                      Hết hàng
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
