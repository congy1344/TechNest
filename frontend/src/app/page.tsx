import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon, CreditCardIcon, SealCheckIcon, ShieldCheckIcon } from "@phosphor-icons/react/ssr";
import { ProductGrid, ProductGridSkeleton } from "@/components/catalog/product-grid";
import { FlashSaleSection } from "@/components/flash-sale/flash-sale-section";
import { Skeleton } from "@/components/ui/skeleton";
import { serverApi } from "@/lib/api/server";
import type { components } from "@/lib/api/schema";
import { formatVnd } from "@/lib/format";

async function HeroShowcase() {
  const query = new URLSearchParams({ sort: "newest", size: "1" });
  const { data } = await serverApi.GET("/api/catalog/products", {
    // The generated schema wraps Spring's query map in `params`; the wire API uses flat keys.
    params: { query: { params: Object.fromEntries(query) as unknown as components["schemas"]["MultiValueMapStringString"] } },
    querySerializer: () => query.toString(),
  });
  const featured = data?.items[0];
  if (!featured) return <Skeleton className="h-[340px] w-full rounded-xl motion-reduce:animate-none" />;

  return (
    <Link
      href={`/products/${featured.slug}`}
      className="group block w-full overflow-hidden rounded-xl bg-white p-5 text-[#141A16] shadow-xl transition-transform duration-300 ease-(--ease-spring) hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-white">
        <Image
          src={featured.thumbnailUrl}
          alt={featured.name}
          fill
          priority
          sizes="(max-width: 1023px) 90vw, 520px"
          className="object-contain p-3 transition-transform duration-300 ease-(--ease-spring) motion-safe:group-hover:scale-[1.03] motion-reduce:transition-none"
        />
      </div>
      <div className="mt-4 flex items-end justify-between gap-4 border-t border-[#E6EAE4] pt-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#58635C]">{featured.brandName}</p>
          <p className="truncate text-base font-semibold tracking-tight">{featured.name}</p>
        </div>
        <p className="shrink-0 text-base font-bold text-[#1B4332] tabular-nums">{formatVnd(featured.priceFrom)}</p>
      </div>
    </Link>
  );
}

async function Categories() {
  const { data } = await serverApi.GET("/api/catalog/categories");
  if (!data) throw new Error("Không thể tải danh mục. Vui lòng thử lại.");

  const previews = await Promise.all(
    data.map(async (category) => {
      const q = new URLSearchParams({ category: category.slug, sort: "newest", size: "1" });
      const res = await serverApi.GET("/api/catalog/products", {
        params: { query: { params: Object.fromEntries(q) as unknown as components["schemas"]["MultiValueMapStringString"] } },
        querySerializer: () => q.toString(),
      });
      return res.data?.items[0]?.thumbnailUrl ?? null;
    }),
  );

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {data.map((category, index) => {
        const thumb = previews[index];
        return (
          <Link
            key={category.slug}
            href={`/products?category=${encodeURIComponent(category.slug)}`}
            className="group flex flex-col overflow-hidden rounded-xl border border-border bg-card p-4 transition-[transform,box-shadow,border-color] duration-200 ease-(--ease-spring) hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            <div className="relative mb-3 aspect-[4/3] w-full overflow-hidden rounded-lg bg-white p-3">
              {thumb && (
                <Image
                  src={thumb}
                  alt=""
                  fill
                  sizes="(max-width: 639px) 45vw, (max-width: 1023px) 30vw, 220px"
                  className="object-contain p-2 transition-transform duration-300 ease-(--ease-spring) motion-safe:group-hover:scale-105 motion-reduce:transition-none"
                />
              )}
            </div>
            <h3 className="text-base font-semibold tracking-tight group-hover:text-primary">{category.name}</h3>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">{category.productCount} sản phẩm</p>
          </Link>
        );
      })}
    </div>
  );
}

async function NewArrivals() {
  const query = new URLSearchParams({ sort: "newest", size: "8" });
  const { data } = await serverApi.GET("/api/catalog/products", {
    // The generated schema wraps Spring's query map in `params`; the wire API uses flat keys.
    params: { query: { params: Object.fromEntries(query) as unknown as components["schemas"]["MultiValueMapStringString"] } },
    querySerializer: () => query.toString(),
  });
  if (!data) throw new Error("Không thể tải sản phẩm mới. Vui lòng thử lại.");
  return <ProductGrid products={data.items} />;
}

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-7xl space-y-14 px-4 py-8 md:px-8 md:py-10">
      <section aria-labelledby="hero-title" className="space-y-4">
        <div className="grid items-center overflow-hidden rounded-2xl bg-[#163024] text-white dark:border dark:border-border dark:bg-[#11241B] lg:grid-cols-12">
          <div className="flex flex-col items-start justify-center gap-6 p-8 sm:p-12 lg:col-span-6">
            <h1 id="hero-title" className="max-w-lg text-[36px] leading-[1.08] font-bold tracking-[-0.025em] md:text-[48px]">
              Công nghệ chính hãng. Giá minh bạch.
            </h1>
            <p className="max-w-md text-base leading-relaxed text-white/80">
              Chọn đúng cấu hình laptop, điện thoại và phụ kiện với thông số rõ ràng và bảo hành chính hãng 24 tháng.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/products"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-white px-6 text-sm font-semibold text-[#141A16] shadow-sm transition-colors hover:bg-[#EAF2EE] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                <span>Khám phá</span>
                <ArrowRightIcon weight="bold" aria-hidden="true" className="size-4" />
              </Link>
              <Link
                href="/products?sort=newest"
                className="inline-flex h-11 items-center rounded-lg border border-white/25 px-5 text-sm font-medium text-white transition-colors hover:bg-white/10 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                Mới về
              </Link>
            </div>
          </div>
          <div className="p-6 sm:p-8 lg:col-span-6">
            <Suspense fallback={<Skeleton className="h-[340px] w-full rounded-xl bg-white/15 motion-reduce:animate-none" />}>
              <HeroShowcase />
            </Suspense>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex items-start gap-3.5 rounded-xl border border-border bg-card px-5 py-4">
            <CreditCardIcon weight="regular" aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <h2 className="text-sm font-semibold">Trả góp 0%</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Duyệt nhanh, minh bạch từng kỳ thanh toán.</p>
            </div>
          </div>
          <div className="flex items-start gap-3.5 rounded-xl border border-border bg-card px-5 py-4">
            <ShieldCheckIcon weight="regular" aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <h2 className="text-sm font-semibold">Bảo hành 24 tháng</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Chính hãng, hỗ trợ 1 đổi 1 trong 30 ngày.</p>
            </div>
          </div>
          <div className="flex items-start gap-3.5 rounded-xl border border-border bg-card px-5 py-4">
            <SealCheckIcon weight="regular" aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <h2 className="text-sm font-semibold">VNPay và COD</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Thanh toán trực tuyến hoặc khi nhận hàng.</p>
            </div>
          </div>
        </div>
      </section>
      <Suspense fallback={null}><FlashSaleSection /></Suspense>
      <section aria-labelledby="categories-title" className="space-y-6">
        <h2 id="categories-title" className="text-2xl font-bold tracking-tight md:text-[30px]">Khám phá danh mục</h2>
        <Suspense fallback={<div aria-label="Đang tải danh mục" role="status" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">{Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-52 rounded-xl motion-reduce:animate-none" />)}</div>}>
          <Categories />
        </Suspense>
      </section>
      <section aria-labelledby="new-title" className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 id="new-title" className="text-2xl font-bold tracking-tight md:text-[30px]">Mới về</h2>
          <Link
            href="/products?sort=newest"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground shadow-2xs transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span>Xem tất cả</span>
            <ArrowRightIcon weight="regular" aria-hidden="true" className="size-4" />
          </Link>
        </div>
        <Suspense fallback={<ProductGridSkeleton count={8} />}>
          <NewArrivals />
        </Suspense>
      </section>
    </main>
  );
}
