"use client";

import { XIcon } from "@phosphor-icons/react";
import { useCatalogNavigation } from "@/components/catalog/product-grid";
import { Button } from "@/components/ui/button";
import type { components } from "@/lib/api/schema";
import { parseFilters, toggleValue, type CatalogFilters } from "@/lib/catalog/filters";
import { formatVnd } from "@/lib/format";

export function ActiveFilters({ facets, categories }: { facets: components["schemas"]["Facets"]; categories: components["schemas"]["CategoryResponse"][] }) {
  const { filters, updateFilters } = useCatalogNavigation();
  const chips: { key: string; label: string; patch: Partial<CatalogFilters> }[] = [];
  if (filters.category) chips.push({ key: "category", label: categories.find((category) => category.slug === filters.category)?.name ?? filters.category, patch: { category: undefined, specs: {} } });
  if (filters.q) chips.push({ key: "q", label: `Tìm: ${filters.q}`, patch: { q: undefined, sort: filters.sort === "relevance" ? "newest" : filters.sort } });
  for (const brand of filters.brands) chips.push({ key: `brand-${brand}`, label: facets.brands.find((item) => item.slug === brand)?.name ?? brand, patch: { brands: toggleValue(filters.brands, brand) } });
  if (filters.minPrice !== undefined) chips.push({ key: "minPrice", label: `Từ ${formatVnd(filters.minPrice)}`, patch: { minPrice: undefined } });
  if (filters.maxPrice !== undefined) chips.push({ key: "maxPrice", label: `Đến ${formatVnd(filters.maxPrice)}`, patch: { maxPrice: undefined } });
  for (const [key, values] of Object.entries(filters.specs)) {
    for (const value of values) chips.push({ key: `spec-${key}-${value}`, label: `${facets.specs.find((spec) => spec.key === key)?.label ?? key}: ${value}`, patch: { specs: { ...filters.specs, [key]: toggleValue(values, value) } } });
  }
  if (!chips.length) return null;

  return (
    <div aria-label="Bộ lọc đang áp dụng" className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <Button
          key={chip.key}
          type="button"
          variant="outline"
          aria-label={`Xóa bộ lọc ${chip.label}`}
          onClick={() => updateFilters(chip.patch)}
          className="h-8 max-w-full gap-1.5 rounded-full border-primary/25 bg-accent px-3 text-xs font-medium text-accent-foreground hover:bg-accent/80"
        >
          <span className="truncate">{chip.label}</span>
          <XIcon weight="bold" aria-hidden="true" className="size-3 shrink-0" />
        </Button>
      ))}
      <Button
        type="button"
        variant="ghost"
        onClick={() => updateFilters(parseFilters(new URLSearchParams()))}
        className="h-8 rounded-full px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        Xóa tất cả
      </Button>
    </div>
  );
}

export function ClearFilters() {
  const { updateFilters } = useCatalogNavigation();
  return <Button type="button" onClick={() => updateFilters(parseFilters(new URLSearchParams()))} className="mt-6 h-10 rounded-full px-6">Xóa bộ lọc</Button>;
}
