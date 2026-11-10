export type CatalogFilters = {
  category?: string;
  brands: string[];
  minPrice?: number;
  maxPrice?: number;
  q?: string;
  specs: Record<string, string[]>;
  sort: "relevance" | "newest" | "price_asc" | "price_desc";
  page: number;
};

function nonNegativeInteger(value: string | null): number | undefined {
  if (!value?.trim()) return undefined;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : undefined;
}

function list(value: string): string[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

export function parseFilters(params: URLSearchParams): CatalogFilters {
  const q = params.get("q")?.trim() || undefined;
  const sort = params.get("sort");

  return {
    category: params.get("category")?.trim() || undefined,
    brands: params.getAll("brand").flatMap(list),
    minPrice: nonNegativeInteger(params.get("minPrice")),
    maxPrice: nonNegativeInteger(params.get("maxPrice")),
    q,
    specs: Object.fromEntries(
      [...params.keys()]
        .filter((key) => key.startsWith("spec.") && key.length > 5)
        .map((key) => [key.slice(5), params.getAll(key).flatMap(list)] as const)
        .filter(([, values]) => values.length > 0),
    ),
    sort:
      sort === "relevance" || sort === "newest" || sort === "price_asc" || sort === "price_desc"
        ? sort
        : q ? "relevance" : "newest",
    page: nonNegativeInteger(params.get("page")) ?? 0,
  };
}

export function toSearchParams(filters: CatalogFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.category) params.set("category", filters.category);
  if (filters.brands.length) params.set("brand", filters.brands.join(","));
  if (filters.minPrice !== undefined) params.set("minPrice", String(filters.minPrice));
  if (filters.maxPrice !== undefined) params.set("maxPrice", String(filters.maxPrice));
  if (filters.q) params.set("q", filters.q);
  for (const [key, values] of Object.entries(filters.specs)) {
    if (values.length) params.set(`spec.${key}`, values.join(","));
  }
  if (filters.sort !== (filters.q ? "relevance" : "newest")) {
    params.set("sort", filters.sort);
  }
  if (filters.page > 0) params.set("page", String(filters.page));
  return params;
}

export function withFilter(filters: CatalogFilters, patch: Partial<CatalogFilters>): CatalogFilters {
  return { ...filters, ...patch, page: 0 };
}

export function toggleValue(values: string[], value: string): string[] {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}
