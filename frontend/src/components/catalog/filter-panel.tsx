"use client";

import { useId, type FormEvent } from "react";
import { SlidersHorizontalIcon, XIcon } from "@phosphor-icons/react";
import { FacetValues } from "@/components/catalog/facet-values";
import { useCatalogNavigation } from "@/components/catalog/product-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { components } from "@/lib/api/schema";
import { toggleValue } from "@/lib/catalog/filters";

const buttonMotion = "transition-[transform,opacity] duration-(--duration-fast) ease-(--ease-out-soft) motion-reduce:transform-none motion-reduce:transition-none";
const pricePresets = [
  { label: "Dưới 5 triệu", minPrice: undefined, maxPrice: 4_999_999 },
  { label: "5–15 triệu", minPrice: 5_000_000, maxPrice: 15_000_000 },
  { label: "15–30 triệu", minPrice: 15_000_000, maxPrice: 30_000_000 },
  { label: "Trên 30 triệu", minPrice: 30_000_001, maxPrice: undefined },
];

function FilterFields({ facets }: { facets: components["schemas"]["Facets"] }) {
  const id = useId();
  const { filters, updateFilters } = useCatalogNavigation();

  function applyPrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const min = String(data.get("minPrice") ?? "").trim();
    const max = String(data.get("maxPrice") ?? "").trim();
    const minPrice = min ? Number(min) : undefined;
    const maxPrice = max ? Number(max) : undefined;
    const maxInput = form.elements.namedItem("maxPrice") as HTMLInputElement;
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      maxInput.setCustomValidity("Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu.");
      maxInput.reportValidity();
      return;
    }
    updateFilters({ minPrice, maxPrice });
  }

  return (
    <div className="space-y-6">
      {/* ponytail: facet counts only follow category + q, not the other selected filters. */}
      <fieldset>
        <legend className="mb-3 font-mono text-xs font-semibold tracking-[0.1em] text-muted-foreground uppercase">Thương hiệu</legend>
        <FacetValues options={facets.brands.map((brand) => ({ value: brand.slug, label: brand.name, count: brand.count }))} selected={filters.brands} onToggle={(value) => updateFilters({ brands: toggleValue(filters.brands, value) })} />
        {facets.brands.length === 0 && <p className="text-sm text-muted-foreground">Chưa có thương hiệu phù hợp.</p>}
      </fieldset>
      <Separator />
      <fieldset>
        <legend className="mb-3 font-mono text-xs font-semibold tracking-[0.1em] text-muted-foreground uppercase">Khoảng giá (₫)</legend>
        <form key={`${filters.minPrice ?? ""}-${filters.maxPrice ?? ""}`} onSubmit={applyPrice} onInput={(event) => { const form = event.currentTarget; (form.elements.namedItem("maxPrice") as HTMLInputElement).setCustomValidity(""); }} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-min`} className="text-xs text-muted-foreground">Tối thiểu</Label>
              <Input id={`${id}-min`} name="minPrice" type="number" inputMode="numeric" min={0} max={Number.MAX_SAFE_INTEGER} step={1} defaultValue={filters.minPrice ?? ""} placeholder="Từ" className="h-9 min-w-0 rounded-[4px] font-mono text-xs" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-max`} className="text-xs text-muted-foreground">Tối đa</Label>
              <Input id={`${id}-max`} name="maxPrice" type="number" inputMode="numeric" min={0} max={Number.MAX_SAFE_INTEGER} step={1} defaultValue={filters.maxPrice ?? ""} placeholder="Đến" className="h-9 min-w-0 rounded-[4px] font-mono text-xs" />
            </div>
          </div>
          <Button type="submit" variant="secondary" className={`h-9 w-full rounded-[4px] font-semibold ${buttonMotion}`}>Áp dụng giá</Button>
        </form>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {pricePresets.map((preset) => {
            const selected = filters.minPrice === preset.minPrice && filters.maxPrice === preset.maxPrice;
            return (
              <Button
                key={preset.label}
                type="button"
                variant="outline"
                aria-pressed={selected}
                onClick={() => updateFilters({ minPrice: preset.minPrice, maxPrice: preset.maxPrice })}
                className={`h-9 rounded-[4px] px-2 font-mono text-[11px] font-medium ${buttonMotion} ${selected ? "border-foreground bg-foreground text-background hover:bg-foreground hover:text-background" : ""}`}
              >
                {preset.label}
              </Button>
            );
          })}
        </div>
      </fieldset>
      {facets.specs.map((spec) => (
        <fieldset key={spec.key} className="border-t border-border pt-6">
          <legend className="float-left mb-3 w-full font-mono text-xs font-semibold tracking-[0.1em] text-muted-foreground uppercase">{spec.label}</legend>
          <div className="clear-both">
            <FacetValues options={spec.values.map((option) => ({ ...option, label: option.value }))} selected={filters.specs[spec.key] ?? []} onToggle={(value) => updateFilters({ specs: { ...filters.specs, [spec.key]: toggleValue(filters.specs[spec.key] ?? [], value) } })} />
          </div>
        </fieldset>
      ))}
    </div>
  );
}

export function FilterPanel({ facets, mobile = false }: { facets: components["schemas"]["Facets"]; mobile?: boolean }) {
  if (!mobile) {
    return (
      <aside aria-label="Bộ lọc sản phẩm" className="hidden w-60 shrink-0 lg:block">
        <div className="sticky top-24 border-r border-border pr-6">
          <div className="mb-5 flex items-center justify-between border-b border-border pb-3">
            <h2 className="font-mono text-xs font-bold tracking-[0.12em] uppercase">Bộ lọc</h2>
            <SlidersHorizontalIcon weight="bold" aria-hidden="true" className="size-4 text-muted-foreground" />
          </div>
          <FilterFields facets={facets} />
        </div>
      </aside>
    );
  }

  return (
    <div className="lg:hidden">
      <Sheet>
        <SheetTrigger render={<Button variant="outline" className={`h-9 rounded-[4px] px-3.5 text-xs ${buttonMotion}`} />}><SlidersHorizontalIcon weight="bold" aria-hidden="true" />Bộ lọc</SheetTrigger>
        <SheetContent side="bottom" showCloseButton={false} className="max-h-[85dvh] gap-0 rounded-t-[6px] transition-[transform,opacity] duration-(--duration-slow) ease-(--ease-out-soft) motion-reduce:transform-none motion-reduce:transition-none">
          <SheetHeader className="relative shrink-0 border-b pr-16">
            <SheetTitle>Bộ lọc sản phẩm</SheetTitle>
            <SheetDescription>Chọn thương hiệu, khoảng giá và thông số.</SheetDescription>
            <SheetClose render={<Button variant="ghost" className={`absolute top-3 right-3 size-9 rounded-[4px] ${buttonMotion}`} />} aria-label="Đóng bộ lọc"><XIcon weight="bold" aria-hidden="true" /></SheetClose>
          </SheetHeader>
          <div className="overflow-y-auto p-4 pb-8"><FilterFields facets={facets} /></div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
