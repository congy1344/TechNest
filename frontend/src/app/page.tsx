import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRightIcon, CreditCardIcon, DeviceMobileIcon, HeadphonesIcon, LaptopIcon, PlugIcon, SealCheckIcon, ShieldCheckIcon, SparkleIcon, WatchIcon } from "@phosphor-icons/react/ssr";
import { ProductGrid, ProductGridSkeleton } from "@/components/catalog/product-grid";
import { FlashSaleSection } from "@/components/flash-sale/flash-sale-section";
import { Badge } from "@/components/ui/badge";
import { IconBadge } from "@/components/ui/icon-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { serverApi } from "@/lib/api/server";
import type { components } from "@/lib/api/schema";

const categoryIcons = {
  laptop: LaptopIcon,
  "dien-thoai": DeviceMobileIcon,
  "tai-nghe": HeadphonesIcon,
  "dong-ho": WatchIcon,
  "phu-kien": PlugIcon,
};

async function Categories() {
  const { data } = await serverApi.GET("/api/catalog/categories");
  if (!data) throw new Error("Không thể tải danh mục. Vui lòng thử lại.");

  return (
    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
      {data.map((category) => {
        const Icon = categoryIcons[category.slug as keyof typeof categoryIcons] ?? PlugIcon;
        return (
          <Link
            key={category.slug}
            href={`/products?category=${encodeURIComponent(category.slug)}`}
            className="group surface-card surface-card-hover relative flex min-h-40 flex-col justify-between gap-4 p-5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            <div className="flex items-start justify-between gap-2">
              <IconBadge tone="accent" size="md" className="transition-transform duration-300 ease-(--ease-spring) group-hover:scale-105">
                <Icon weight="duotone" />
              </IconBadge>
              <span
                aria-hidden="true"
                className="flex size-8 items-center justify-center rounded-full bg-secondary/80 text-muted-foreground transition-[transform,background-color,color] duration-200 ease-(--ease-spring) group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:bg-accent group-hover:text-accent-foreground"
              >
                <ArrowUpRightIcon weight="bold" className="size-3.5" />
              </span>
            </div>
            <div>
              <h3 className="text-base font-semibold tracking-tight group-hover:text-accent-foreground">{category.name}</h3>
              <p className="mt-1.5 inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                {category.productCount} sản phẩm
              </p>
            </div>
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
    <main className="mx-auto w-full max-w-7xl space-y-16 px-4 py-8 md:px-8 md:py-10">
      <section aria-labelledby="hero-title" className="grid gap-4 lg:grid-cols-12">
        <div className="surface-bezel lg:col-span-8 lg:row-span-2">
          <div className="bg-tech-grid relative flex h-full min-h-88 flex-col items-start justify-center overflow-hidden rounded-[22px] bg-gradient-to-br from-card via-card to-secondary/75 p-7 ring-1 ring-border/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] md:p-11">
            <Badge variant="accent" className="mb-6 gap-1.5 px-3 py-1">
              <SealCheckIcon weight="duotone" aria-hidden="true" />
              TechNest · Chính hãng 100%
            </Badge>
            <h1 id="hero-title" className="max-w-xl text-[38px] leading-[1.08] font-bold tracking-tight md:text-[54px]">
              Công nghệ chính hãng. Giá minh bạch.
            </h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-muted-foreground">
              Tìm thiết bị phù hợp cho công việc, kết nối và những điều bạn yêu thích.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/products"
                className="group inline-flex min-h-12 items-center gap-3 rounded-full bg-gradient-to-b from-neutral-800 to-neutral-950 py-1.5 pr-1.5 pl-6 text-sm font-semibold text-white shadow-[0_8px_20px_-6px_rgba(9,10,13,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] transition-[transform,filter] duration-200 ease-(--ease-spring) hover:brightness-110 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring dark:from-white dark:to-neutral-200 dark:text-neutral-950"
              >
                <span>Khám phá</span>
                <span
                  aria-hidden="true"
                  className="flex size-9 items-center justify-center rounded-full bg-white/15 transition-transform duration-300 ease-(--ease-spring) group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:scale-105 dark:bg-black/10"
                >
                  <ArrowUpRightIcon weight="bold" className="size-4" />
                </span>
              </Link>
              <Link
                href="/products?sort=newest"
                className="inline-flex min-h-12 items-center gap-2 rounded-full border border-border bg-card/90 px-5 text-sm font-semibold text-foreground shadow-2xs transition-[background-color,border-color,transform] duration-200 ease-(--ease-spring) hover:border-foreground/20 hover:bg-secondary active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
              >
                <SparkleIcon weight="duotone" aria-hidden="true" className="size-4 text-accent-foreground" />
                <span>Mới về</span>
              </Link>
            </div>
          </div>
        </div>
        <div className="surface-bezel lg:col-span-4">
          <div className="surface-card flex h-full flex-col justify-between gap-4 p-6">
            <div className="flex items-start justify-between gap-3">
              <IconBadge tone="accent" size="md">
                <CreditCardIcon weight="duotone" />
              </IconBadge>
              <Badge variant="secondary">Duyệt nhanh</Badge>
            </div>
            <div>
              <h2 className="text-xl font-semibold tracking-tight">Trả góp 0%</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                Dễ dàng sở hữu thiết bị bạn cần, minh bạch từng kỳ thanh toán.
              </p>
            </div>
          </div>
        </div>
        <div className="surface-bezel lg:col-span-4">
          <div className="surface-card flex h-full flex-col justify-between gap-4 p-6">
            <div className="flex items-start justify-between gap-3">
              <IconBadge tone="success" size="md">
                <ShieldCheckIcon weight="duotone" />
              </IconBadge>
              <Badge variant="success">1 đổi 1 · 30 ngày</Badge>
            </div>
            <div>
              <h2 className="text-xl font-semibold tracking-tight">Bảo hành 24 tháng</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                An tâm đồng hành chính hãng, hỗ trợ kỹ thuật từ ngày đầu tiên.
              </p>
            </div>
          </div>
        </div>
      </section>
      <Suspense fallback={null}><FlashSaleSection /></Suspense>
      <section aria-labelledby="categories-title" className="space-y-6">
        <h2 id="categories-title" className="text-2xl font-bold tracking-tight md:text-[32px]">Khám phá danh mục</h2>
        <Suspense fallback={<div aria-label="Đang tải danh mục" role="status" className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">{Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-40 rounded-[22px] motion-reduce:animate-none" />)}</div>}>
          <Categories />
        </Suspense>
      </section>
      <section aria-labelledby="new-title" className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 id="new-title" className="text-2xl font-bold tracking-tight md:text-[32px]">Mới về</h2>
          <Link
            href="/products?sort=newest"
            className="group inline-flex min-h-10 items-center gap-2 rounded-full border border-border bg-card pr-2 pl-4 text-sm font-semibold text-foreground shadow-2xs transition-colors hover:border-foreground/20 hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span>Xem tất cả</span>
            <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-full bg-accent text-accent-foreground transition-transform duration-200 ease-(--ease-spring) group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
              <ArrowUpRightIcon weight="bold" className="size-3.5" />
            </span>
          </Link>
        </div>
        <Suspense fallback={<ProductGridSkeleton count={8} />}>
          <NewArrivals />
        </Suspense>
      </section>
    </main>
  );
}
