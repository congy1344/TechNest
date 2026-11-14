import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRightIcon, PlugIcon, CreditCardIcon, HeadphonesIcon, LaptopIcon, ShieldCheckIcon, DeviceMobileIcon, WatchIcon } from "@phosphor-icons/react/ssr";
import { ProductGrid, ProductGridSkeleton } from "@/components/catalog/product-grid";
import { FlashSaleSection } from "@/components/flash-sale/flash-sale-section";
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
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {data.map((category) => {
        const Icon = categoryIcons[category.slug as keyof typeof categoryIcons] ?? PlugIcon;
        return (
          <Link key={category.slug} href={`/products?category=${encodeURIComponent(category.slug)}`} className="flex min-h-36 flex-col items-start gap-4 rounded-2xl border bg-card p-5 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
            <Icon weight="duotone" aria-hidden="true" className="size-6 text-accent-foreground" />
            <div>
              <h3 className="font-semibold">{category.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{category.productCount} sản phẩm</p>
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
    <main className="mx-auto w-full max-w-7xl space-y-16 px-4 py-8 md:px-8 md:py-12">
      <section aria-labelledby="hero-title" className="grid gap-4 md:grid-cols-3">
        <div className="flex min-h-80 flex-col items-start justify-center rounded-2xl bg-muted p-8 md:col-span-2 md:row-span-2 md:p-12">
          <p className="mb-6 text-sm font-medium text-accent-foreground">TechNest · Công nghệ cho mỗi ngày</p>
          <h1 id="hero-title" className="max-w-xl text-[40px] leading-[1.1] font-bold tracking-tight md:text-[56px]">Công nghệ chính hãng. Giá minh bạch.</h1>
          <p className="mt-6 max-w-md leading-relaxed text-muted-foreground">Tìm thiết bị phù hợp cho công việc, kết nối và những điều bạn yêu thích.</p>
          <Link href="/products" className="mt-8 inline-flex min-h-11 items-center gap-4 rounded-full bg-primary px-6 font-medium text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
            Khám phá <ArrowUpRightIcon weight="regular" aria-hidden="true" className="size-5" />
          </Link>
        </div>
        <div className="flex flex-col justify-center rounded-2xl border bg-card p-8">
          <CreditCardIcon weight="regular" aria-hidden="true" className="mb-6 size-6 text-accent-foreground" />
          <h2 className="text-2xl font-semibold tracking-tight">Trả góp 0%</h2>
          <p className="mt-2 text-sm text-muted-foreground">Dễ dàng sở hữu thiết bị bạn cần.</p>
        </div>
        <div className="flex flex-col justify-center rounded-2xl border bg-card p-8">
          <ShieldCheckIcon weight="regular" aria-hidden="true" className="mb-6 size-6 text-accent-foreground" />
          <h2 className="text-2xl font-semibold tracking-tight">Bảo hành 24 tháng</h2>
          <p className="mt-2 text-sm text-muted-foreground">An tâm đồng hành, từ ngày đầu tiên.</p>
        </div>
      </section>
      <Suspense fallback={null}><FlashSaleSection /></Suspense>
      <section aria-labelledby="categories-title" className="space-y-6">
        <h2 id="categories-title" className="text-2xl font-bold tracking-tight md:text-[32px]">Khám phá danh mục</h2>
        <Suspense fallback={<div aria-label="Đang tải danh mục" role="status" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-40 rounded-2xl motion-reduce:animate-none" />)}</div>}>
          <Categories />
        </Suspense>
      </section>
      <section aria-labelledby="new-title" className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 id="new-title" className="text-2xl font-bold tracking-tight md:text-[32px]">Mới về</h2>
          <Link href="/products?sort=newest" className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-medium text-accent-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring">Xem tất cả <ArrowUpRightIcon weight="regular" aria-hidden="true" className="size-4" /></Link>
        </div>
        <Suspense fallback={<ProductGridSkeleton count={8} />}>
          <NewArrivals />
        </Suspense>
      </section>
    </main>
  );
}
