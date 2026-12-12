import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon, ArrowUpRightIcon } from "@phosphor-icons/react/ssr";
import { ProductGrid, ProductGridSkeleton } from "@/components/catalog/product-grid";
import { FlashSaleSection } from "@/components/flash-sale/flash-sale-section";
import { Badge } from "@/components/ui/badge";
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
  if (!featured) return <Skeleton className="h-full min-h-[360px] w-full rounded-none motion-reduce:animate-none" />;

  return (
    <Link
      href={`/products/${featured.slug}`}
      className="group studio-stage relative flex h-full min-h-[360px] flex-col justify-between overflow-hidden lg:min-h-[460px] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-ring"
    >
      <Image
        src={featured.thumbnailUrl}
        alt={featured.name}
        fill
        priority
        sizes="(max-width: 1023px) 100vw, 50vw"
        className="object-cover transition-transform duration-500 ease-(--ease-spring) motion-safe:group-hover:scale-[1.03] motion-reduce:transition-none"
      />
      <div className="relative z-10 flex items-center justify-between p-4">
        <Badge variant="default" className="px-2.5 py-1">
          Nổi bật // 01
        </Badge>
        <span className="inline-flex size-8 items-center justify-center rounded-[3px] bg-background/90 text-foreground backdrop-blur-sm transition-colors group-hover:bg-[#E63900] group-hover:text-white">
          <ArrowUpRightIcon weight="bold" aria-hidden="true" className="size-4" />
        </span>
      </div>
      <div className="relative z-10 flex items-center justify-between gap-4 border-t border-border bg-background/92 px-5 py-3.5 backdrop-blur-md">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{featured.brandName}</p>
          <p className="truncate text-sm font-semibold">{featured.name}</p>
        </div>
        <p className="shrink-0 font-mono text-sm font-bold tabular-nums">{formatVnd(featured.priceFrom)}</p>
      </div>
    </Link>
  );
}

async function Categories() {
  const { data } = await serverApi.GET("/api/catalog/categories");
  if (!data) throw new Error("Không thể tải danh mục. Vui lòng thử lại.");

  return (
    <div className="grid grid-cols-2 border-t border-l border-border sm:grid-cols-3 lg:grid-cols-5">
      {data.map((category, index) => (
        <Link
          key={category.slug}
          href={`/products?category=${encodeURIComponent(category.slug)}`}
          className="group flex min-h-40 flex-col justify-between border-r border-b border-border bg-card p-6 transition-colors duration-150 hover:bg-foreground hover:text-background focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-ring"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-semibold text-muted-foreground transition-colors group-hover:text-[#FF5526]">
              {String(index + 1).padStart(2, "0")}
            </span>
            <ArrowUpRightIcon
              weight="bold"
              aria-hidden="true"
              className="size-4 text-muted-foreground transition-transform duration-200 ease-(--ease-spring) group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-background"
            />
          </div>
          <div>
            <h3 className="text-lg font-bold tracking-tight">{category.name}</h3>
            <p className="mt-1 font-mono text-xs text-muted-foreground transition-colors group-hover:text-background/70 tabular-nums">
              {category.productCount} sản phẩm
            </p>
          </div>
        </Link>
      ))}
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
    <main className="mx-auto w-full max-w-7xl space-y-16 px-4 py-8 md:px-8 md:py-10">
      <section aria-labelledby="hero-title">
        <div className="grid overflow-hidden rounded-[4px] border border-border bg-card lg:grid-cols-12">
          <div className="flex flex-col justify-between gap-10 p-7 sm:p-10 lg:col-span-6 lg:p-12">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
              <span aria-hidden="true" className="size-2 rounded-[1px] bg-[#E63900]" />
              <span>00 / TechNest Hardware</span>
            </div>
            <div className="space-y-5">
              <h1 id="hero-title" className="text-[38px] leading-[1.03] font-bold tracking-[-0.035em] md:text-[54px]">
                Công nghệ chính hãng. Giá minh bạch.
              </h1>
              <p className="max-w-md text-base leading-relaxed text-muted-foreground">
                Thiết bị công nghệ tuyển chọn, thông số rõ ràng và giá niêm yết chuẩn xác từng cấu hình.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/products"
                className="inline-flex h-12 items-center gap-3 rounded-[4px] bg-foreground px-6 text-sm font-semibold text-background transition-colors hover:bg-[#E63900] hover:text-white active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
              >
                <span>Khám phá</span>
                <ArrowRightIcon weight="bold" aria-hidden="true" className="size-4" />
              </Link>
              <Link
                href="/products?sort=newest"
                className="inline-flex h-12 items-center rounded-[4px] border border-border bg-background px-6 text-sm font-semibold text-foreground transition-colors hover:border-foreground hover:bg-foreground hover:text-background active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
              >
                Mới về
              </Link>
            </div>
          </div>
          <div className="border-t border-border lg:col-span-6 lg:border-t-0 lg:border-l">
            <Suspense fallback={<Skeleton className="h-full min-h-[360px] w-full rounded-none motion-reduce:animate-none lg:min-h-[460px]" />}>
              <HeroShowcase />
            </Suspense>
          </div>
        </div>
        <div className="grid divide-y divide-border rounded-b-[4px] border-x border-b border-border bg-card md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="flex items-start gap-3 px-6 py-4">
            <span className="font-mono text-xs font-bold text-[#E63900]">01</span>
            <div>
              <h2 className="text-sm font-semibold">Trả góp 0%</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Duyệt nhanh, minh bạch từng kỳ thanh toán.</p>
            </div>
          </div>
          <div className="flex items-start gap-3 px-6 py-4">
            <span className="font-mono text-xs font-bold text-[#E63900]">02</span>
            <div>
              <h2 className="text-sm font-semibold">Bảo hành 24 tháng</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Chính hãng, 1 đổi 1 trong 30 ngày đầu.</p>
            </div>
          </div>
          <div className="flex items-start gap-3 px-6 py-4">
            <span className="font-mono text-xs font-bold text-[#E63900]">03</span>
            <div>
              <h2 className="text-sm font-semibold">VNPay &amp; COD</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Thanh toán trực tuyến hoặc khi nhận hàng.</p>
            </div>
          </div>
        </div>
      </section>
      <Suspense fallback={null}><FlashSaleSection /></Suspense>
      <section aria-labelledby="categories-title" className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
          <div className="space-y-1">
            <p className="font-mono text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">02 / Danh mục</p>
            <h2 id="categories-title" className="text-2xl font-bold tracking-tight md:text-[32px]">Khám phá danh mục</h2>
          </div>
        </div>
        <Suspense fallback={<div aria-label="Đang tải danh mục" role="status" className="grid grid-cols-2 border-t border-l border-border sm:grid-cols-3 lg:grid-cols-5">{Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-40 rounded-none border-r border-b border-border motion-reduce:animate-none" />)}</div>}>
          <Categories />
        </Suspense>
      </section>
      <section aria-labelledby="new-title" className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
          <div className="space-y-1">
            <p className="font-mono text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">03 / Mới về</p>
            <h2 id="new-title" className="text-2xl font-bold tracking-tight md:text-[32px]">Mới về</h2>
          </div>
          <Link
            href="/products?sort=newest"
            className="inline-flex h-9 items-center gap-2 rounded-[4px] border border-border bg-background px-4 text-xs font-semibold tracking-wider text-foreground uppercase transition-colors hover:border-foreground hover:bg-foreground hover:text-background focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span>Xem tất cả</span>
            <ArrowUpRightIcon weight="bold" aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
        <Suspense fallback={<ProductGridSkeleton count={8} />}>
          <NewArrivals />
        </Suspense>
      </section>
    </main>
  );
}
