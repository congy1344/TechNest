import { Suspense, ViewTransition } from "react";
import Link from "next/link";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import { ActiveFilters, ClearFilters } from "@/components/catalog/active-filters";
import { FilterPanel } from "@/components/catalog/filter-panel";
import { Pagination } from "@/components/catalog/pagination";
import { CatalogNavigation, ProductGrid } from "@/components/catalog/product-grid";
import { SortSelect } from "@/components/catalog/sort-select";
import { WakeUpNotice } from "@/components/wake-up-notice";
import { serverApi } from "@/lib/api/server";
import type { components } from "@/lib/api/schema";
import { parseFilters, toSearchParams } from "@/lib/catalog/filters";
import Loading from "./loading";

type ProductsPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function loadCatalog(query: URLSearchParams, filters: ReturnType<typeof parseFilters>) {
  try {
    const [productsResult, facetsResult, categoriesResult] = await Promise.all([
      serverApi.GET("/api/catalog/products", {
        // Work around the generated Spring query-map wrapper; send the contract's flat keys.
        params: { query: { params: Object.fromEntries(query) as unknown as components["schemas"]["MultiValueMapStringString"] } },
        querySerializer: () => query.toString(),
      }),
      serverApi.GET("/api/catalog/products/facets", { params: { query: { category: filters.category, q: filters.q } } }),
      serverApi.GET("/api/catalog/categories"),
    ]);
    return {
      products: productsResult.data,
      facets: facetsResult.data,
      categories: categoriesResult.data,
    };
  } catch {
    return null;
  }
}

async function ProductListing({ searchParams }: ProductsPageProps) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (Array.isArray(value)) value.forEach((item) => params.append(key, item));
    else if (value !== undefined) params.set(key, value);
  }
  const filters = parseFilters(params);
  const query = toSearchParams(filters);
  const loaded = await loadCatalog(query, filters);
  const products = loaded?.products;
  const facets = loaded?.facets;
  const categories = loaded?.categories;
  const title = categories?.find((category) => category.slug === filters.category)?.name
    ?? (filters.q ? `Kết quả cho "${filters.q}"` : "Tất cả sản phẩm");

  if (!products || !facets || !categories) {
    return (
      <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-12 md:px-8">
        <h1 className="text-[32px] font-bold tracking-tight">{title}</h1>
        <WakeUpNotice message="Không thể tải danh sách sản phẩm lúc này." />
        <Link href="/products" className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-5 text-sm font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          Xóa bộ lọc
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 md:px-8 md:py-12">
      <header className="mb-8 space-y-2 border-b border-border pb-6">
        <h1 className="text-[32px] leading-tight font-semibold tracking-[-0.02em] md:text-[40px]">{title}</h1>
        <p className="tnum text-sm text-muted-foreground">{products.totalItems} sản phẩm</p>
      </header>
      <CatalogNavigation filters={filters}>
        <div className="flex items-start gap-8">
          <FilterPanel facets={facets} />
          <div className="min-w-0 flex-1 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <FilterPanel facets={facets} mobile />
              <div className="ml-auto"><SortSelect /></div>
            </div>
            <ActiveFilters facets={facets} categories={categories} />
            {products.items.length > 0 ? <ProductGrid products={products.items} /> : (
              <div role="status" className="flex min-h-80 flex-col items-center justify-center rounded-[18px] border border-border bg-card px-6 py-12 text-center">
                <MagnifyingGlassIcon weight="duotone" aria-hidden="true" className="mb-6 size-10 text-muted-foreground" />
                <h2 className="text-xl font-semibold">Không tìm thấy sản phẩm phù hợp</h2>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">Thử xóa bớt bộ lọc hoặc thay đổi từ khóa để tìm thêm sản phẩm.</p>
                <ClearFilters />
              </div>
            )}
            <Pagination filters={filters} page={products.page} totalPages={products.totalPages} />
          </div>
        </div>
      </CatalogNavigation>
    </main>
  );
}

export default function ProductsPage(props: ProductsPageProps) {
  return (
    <Suspense fallback={<Loading />}>
      <ViewTransition enter="products-reveal" default="none">
        <ProductListing {...props} />
      </ViewTransition>
    </Suspense>
  );
}
