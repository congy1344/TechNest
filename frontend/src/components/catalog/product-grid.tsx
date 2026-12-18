"use client";

import { createContext, useContext, useOptimistic, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ProductCard } from "@/components/catalog/product-card";
import { Skeleton } from "@/components/ui/skeleton";
import type { components } from "@/lib/api/schema";
import { toSearchParams, withFilter, type CatalogFilters } from "@/lib/catalog/filters";

const CatalogNavigationContext = createContext<{
  filters: CatalogFilters;
  pending: boolean;
  updateFilters: (patch: Partial<CatalogFilters>) => void;
} | null>(null);

export function CatalogNavigation({ filters, children }: { filters: CatalogFilters; children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [optimisticFilters, setOptimisticFilters] = useOptimistic(filters);

  function updateFilters(patch: Partial<CatalogFilters>) {
    const next = withFilter(optimisticFilters, patch);
    startTransition(() => {
      setOptimisticFilters(next);
      const query = toSearchParams(next).toString();
      router.replace(query ? `/products?${query}` : "/products", { scroll: false });
    });
  }

  return <CatalogNavigationContext value={{ filters: optimisticFilters, pending, updateFilters }}>{children}</CatalogNavigationContext>;
}

export function useCatalogNavigation() {
  const context = useContext(CatalogNavigationContext);
  if (!context) throw new Error("Catalog controls require CatalogNavigation");
  return context;
}

export function ProductGrid({ products }: { products: components["schemas"]["ProductCard"][] }) {
  const navigation = useContext(CatalogNavigationContext);
  return (
    <div aria-busy={navigation?.pending ?? false} className={`grid grid-cols-2 gap-4 transition-opacity duration-(--duration-base) ease-(--ease-out-soft) motion-reduce:transition-none sm:grid-cols-3 xl:grid-cols-4 ${navigation?.pending ? "opacity-50" : ""}`}>
      {products.map((product) => <ProductCard key={product.id} product={product} />)}
    </div>
  );
}

export function ProductGridSkeleton({ count = 24 }: { count?: number }) {
  return (
    <div role="status" aria-label="Đang tải sản phẩm" className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} aria-hidden="true" className="overflow-hidden rounded-[18px] border border-border/70 bg-card">
          <Skeleton className="aspect-square rounded-none motion-reduce:animate-none" />
          <div className="p-4">
            <Skeleton className="h-3.5 w-16 motion-reduce:animate-none" />
            <Skeleton className="mt-2 h-12 w-full motion-reduce:animate-none" />
            <Skeleton className="mt-3 h-5 w-24 motion-reduce:animate-none" />
            <Skeleton className="mt-1 h-4 w-20 motion-reduce:animate-none" />
          </div>
        </div>
      ))}
    </div>
  );
}
