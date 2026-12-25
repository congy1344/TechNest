import { ViewTransition } from "react";
import { ProductGridSkeleton } from "@/components/catalog/product-grid";
import { SlowLoadHint } from "@/components/slow-load-hint";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <ViewTransition exit="products-placeholder" default="none">
      <main aria-busy="true" className="mx-auto w-full max-w-7xl px-4 py-8 md:px-8 md:py-12">
        <h1 className="sr-only">Đang tải danh sách sản phẩm</h1>
        <div className="mb-6 empty:mb-0">
          <SlowLoadHint />
        </div>
        <div aria-hidden="true" className="mb-8 space-y-3"><Skeleton className="h-12 w-64 max-w-full motion-reduce:animate-none" /><Skeleton className="h-5 w-24 motion-reduce:animate-none" /></div>
        <div className="flex items-start gap-8">
          <div aria-hidden="true" className="hidden w-60 shrink-0 space-y-6 lg:block">
            <Skeleton className="h-7 w-24 motion-reduce:animate-none" />
            {Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-44 w-full rounded-2xl motion-reduce:animate-none" />)}
          </div>
          <div className="min-w-0 flex-1 space-y-6">
            <div aria-hidden="true" className="flex justify-between gap-4"><Skeleton className="h-11 w-28 rounded-full motion-reduce:animate-none lg:hidden" /><Skeleton className="ml-auto h-11 w-44 rounded-full motion-reduce:animate-none" /></div>
            <ProductGridSkeleton />
          </div>
        </div>
      </main>
    </ViewTransition>
  );
}
