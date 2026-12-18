import { cache, Suspense } from "react";
import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CaretRightIcon } from "@phosphor-icons/react/ssr";
import { BuyBox } from "@/components/product/buy-box";
import { Gallery } from "@/components/product/gallery";
import { ProductReviews } from "@/components/product/product-reviews";
import { SpecTable } from "@/components/product/spec-table";
import { Skeleton } from "@/components/ui/skeleton";
import { serverApi } from "@/lib/api/server";

type ProductPageProps = { params: Promise<{ slug: string }> };

const getProduct = cache(async (slug: string) => {
  "use cache";
  // Include the gallery in per-link prefetches while refreshing price and stock frequently.
  // ponytail: displayed price/stock may lag up to 30s; cart and checkout always re-check against the DB.
  cacheLife({ stale: 30, revalidate: 30, expire: 300 });
  const { data, response } = await serverApi.GET("/api/catalog/products/{slug}", {
    params: { path: { slug } },
  });
  if (response.status === 404) notFound();
  if (!data) throw new Error("Không thể tải sản phẩm. Vui lòng thử lại.");
  return data;
});

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  return { title: product.name, description: product.description.slice(0, 160) };
}

function BuyBoxSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <Skeleton className="h-5 w-24" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-5 w-24" />
      <Skeleton className="h-11 w-full rounded-full" />
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div role="status" className="space-y-8">
      <span className="sr-only">Đang tải sản phẩm</span>
      <Skeleton className="h-5 w-64 max-w-full" />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] lg:gap-12">
        <div aria-hidden="true" className="space-y-4">
          <Skeleton className="aspect-square w-full rounded-2xl" />
          <div className="flex gap-3">{[0, 1, 2].map((index) => <Skeleton key={index} className="size-20 rounded-lg" />)}</div>
        </div>
        <BuyBoxSkeleton />
      </div>
    </div>
  );
}

async function ProductContent({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = await getProduct(slug);
  const linkClass = "inline-flex min-h-11 items-center text-muted-foreground hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-8 text-sm">
        <ol className="flex flex-wrap items-center gap-x-2">
          <li><Link href="/" className={linkClass}>Trang chủ</Link></li>
          <li className="flex items-center gap-2"><CaretRightIcon weight="regular" aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" /><Link href={`/products?category=${encodeURIComponent(product.category.slug)}`} className={linkClass}>{product.category.name}</Link></li>
          <li className="flex min-w-0 items-center gap-2"><CaretRightIcon weight="regular" aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" /><span aria-current="page" className="py-3">{product.name}</span></li>
        </ol>
      </nav>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] lg:gap-12">
        <Gallery key={product.slug} images={product.images} name={product.name} slug={product.slug} />
        <div className="min-w-0 lg:sticky lg:top-24">
          <Suspense fallback={<BuyBoxSkeleton />}><BuyBox product={product} /></Suspense>
        </div>
      </div>
      <div className="mt-12 space-y-12 border-t pt-12 md:mt-16 md:pt-16">
        <section aria-labelledby="product-description" className="max-w-3xl space-y-5">
          <h2 id="product-description" className="text-2xl font-normal tracking-[-0.02em]">Mô tả sản phẩm</h2>
          <p className="leading-relaxed whitespace-pre-line text-muted-foreground">{product.description}</p>
        </section>
        <section aria-labelledby="product-specs" className="max-w-4xl space-y-5">
          <h2 id="product-specs" className="text-2xl font-normal tracking-[-0.02em]">Thông số kỹ thuật</h2>
          <SpecTable specs={product.specs} />
        </section>
        <ProductReviews key={slug} slug={slug} />
      </div>
    </>
  );
}

export default function ProductPage(props: ProductPageProps) {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 md:px-8 md:py-12">
      <Suspense fallback={<ProductSkeleton />}><ProductContent {...props} /></Suspense>
    </main>
  );
}
