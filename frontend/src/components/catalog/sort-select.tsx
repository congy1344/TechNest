"use client";

import { useCatalogNavigation } from "@/components/catalog/product-grid";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { CatalogFilters } from "@/lib/catalog/filters";

const sorts: { value: CatalogFilters["sort"]; label: string }[] = [
  { value: "relevance", label: "Liên quan" },
  { value: "newest", label: "Mới nhất" },
  { value: "price_asc", label: "Giá thấp đến cao" },
  { value: "price_desc", label: "Giá cao đến thấp" },
];

export function SortSelect() {
  const { filters, updateFilters } = useCatalogNavigation();
  const options = sorts.filter((sort) => sort.value !== "relevance" || filters.q);
  const value = !filters.q && filters.sort === "relevance" ? "newest" : filters.sort;

  return (
    <Select value={value} onValueChange={(next) => { const sort = options.find((option) => option.value === next); if (sort) updateFilters({ sort: sort.value }); }}>
      <SelectTrigger aria-label="Sắp xếp sản phẩm" className="min-h-10 min-w-44 rounded-full border-border bg-card px-4 shadow-2xs">
        <SelectValue>{options.find((option) => option.value === value)?.label}</SelectValue>
      </SelectTrigger>
      <SelectContent className="animate-none duration-(--duration-base) motion-reduce:animate-none">
        {options.map((sort) => <SelectItem key={sort.value} value={sort.value} className="min-h-10 rounded-xl">{sort.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
