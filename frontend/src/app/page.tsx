import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  BriefcaseIcon,
  CaretRightIcon,
  DeviceMobileIcon,
  HeadphonesIcon,
  LaptopIcon,
  PlugIcon,
  WatchIcon,
} from "@phosphor-icons/react/ssr";
import { ProductGrid, ProductGridSkeleton } from "@/components/catalog/product-grid";
import { FlashSaleSection } from "@/components/flash-sale/flash-sale-section";
import { SlowLoadHint } from "@/components/slow-load-hint";
import { Skeleton } from "@/components/ui/skeleton";
import { WakeUpNotice } from "@/components/wake-up-notice";
import { serverApi } from "@/lib/api/server";
import type { components } from "@/lib/api/schema";
import { formatVnd } from "@/lib/format";

const quickHardwareRows = [
  {
    href: "/products?category=laptop",
    title: "Laptop",
    subtitle: "MacBook Air M3, Pro, Dell XPS",
    icon: LaptopIcon,
  },
  {
    href: "/products?category=dien-thoai",
    title: "Điện thoại",
    subtitle: "iPhone, Xiaomi, Samsung chính hãng",
    icon: DeviceMobileIcon,
  },
  {
    href: "/products?category=tai-nghe",
    title: "Tai nghe",
    subtitle: "AirPods Pro 2, Sony, Sennheiser",
    icon: HeadphonesIcon,
  },
  {
    href: "/products?category=phu-kien",
    title: "Phụ kiện",
    subtitle: "Bàn phím cơ, chuột, đồng hồ",
    icon: WatchIcon,
  },
];

const proHighlights = [
  {
    title: "Trả góp 0%",
    detail: "Áp dụng linh hoạt theo cấu hình, minh bạch chi phí ngay ở bước thanh toán.",
  },
  {
    title: "Bảo hành 24 tháng",
    detail: "Thiết bị chính hãng nguyên hộp, hỗ trợ 1 đổi 1 trong 30 ngày đầu sử dụng.",
  },
  {
    title: "VNPay và COD",
    detail: "Thanh toán trực tuyến VNPay giữ suất 15 phút hoặc trả tiền khi nhận hàng.",
  },
];

const showcaseTiles = [
  {
    href: "/products?category=laptop",
    title: "Lập trình & Đồ họa",
    description: "Apple Silicon, Intel Core Ultra, màn hình chuẩn màu 2K–3K và RAM từ 16GB.",
    icon: LaptopIcon,
    dark: false,
  },
  {
    href: "/products?category=tai-nghe",
    title: "Âm thanh & Chống ồn",
    description: "Tai nghe over-ear và true wireless lọc tạp âm hiệu quả cho họp và làm việc.",
    icon: HeadphonesIcon,
    dark: true,
  },
  {
    href: "/products?category=dien-thoai",
    title: "Di động & Hệ sinh thái",
    description: "Smartphone pin bền, sạc nhanh và đồng bộ mượt mà với máy tính xách tay.",
    icon: BriefcaseIcon,
    dark: true,
  },
  {
    href: "/products?category=phu-kien",
    title: "Phụ kiện bàn làm việc",
    description: "Bàn phím không dây đa thiết bị, chuột công thái học và củ sạc GaN gọn nhẹ.",
    icon: PlugIcon,
    dark: false,
  },
];

const buyingStandards = [
  {
    title: "Thông số theo từng biến thể",
    detail: "Mỗi bản RAM, bộ nhớ và màu sắc hiển thị rõ SKU, tồn kho và giá niêm yết.",
  },
  {
    title: "Flash Sale thời gian thực",
    detail: "Số suất còn lại đồng bộ trực tiếp qua SSE và kiểm soát tồn kho ở backend.",
  },
  {
    title: "Thanh toán rõ ràng",
    detail: "Hỗ trợ VNPay và COD với chi tiết đơn hàng cập nhật tức thì.",
  },
  {
    title: "Đánh giá xác thực",
    detail: "Chỉ đơn hàng đã giao mới được gửi nhận xét 1–5 sao để giữ độ tin cậy.",
  },
];

async function HeroShowcase() {
  let featured = null;
  try {
    const query = new URLSearchParams({ sort: "newest", size: "1" });
    const { data } = await serverApi.GET("/api/catalog/products", {
      // The generated schema wraps Spring's query map in `params`; the wire API uses flat keys.
      params: { query: { params: Object.fromEntries(query) as unknown as components["schemas"]["MultiValueMapStringString"] } },
      querySerializer: () => query.toString(),
    });
    featured = data?.items[0] ?? null;
  } catch {
    featured = null;
  }

  if (!featured) {
    return (
      <div className="mx-auto grid max-w-4xl gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {quickHardwareRows.map((row) => {
          const Icon = row.icon;
          return (
            <Link
              key={row.href}
              href={row.href}
              className="group apple-tile-hover flex flex-col items-center gap-2 rounded-[18px] border border-border/80 bg-white px-5 py-6 text-center text-[#1D1D1F] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-[#F5F5F7] text-[#1D1D1F]">
                <Icon weight="regular" aria-hidden="true" className="size-5" />
              </span>
              <p className="text-sm font-semibold">{row.title}</p>
              <p className="text-xs text-[#6E6E73]">{row.subtitle}</p>
            </Link>
          );
        })}
      </div>
    );
  }

  return (
    <Link
      href={`/products/${featured.slug}`}
      className="group apple-tile-hover mx-auto flex max-w-4xl flex-col items-center gap-8 rounded-[18px] border border-border/70 bg-white px-6 py-8 text-left text-[#1D1D1F] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring md:flex-row md:px-10 md:py-9"
    >
      <div className="relative h-52 w-full shrink-0 overflow-hidden rounded-[12px] bg-white md:h-60 md:w-80">
        <Image
          src={featured.thumbnailUrl}
          alt={featured.name}
          fill
          priority
          sizes="(max-width: 767px) 90vw, 320px"
          className="apple-img-zoom object-contain p-2"
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-center text-center md:items-start md:text-left">
        <p className="text-xs font-medium text-[#6E6E73]">{featured.brandName}</p>
        <h2 className="mt-1.5 text-2xl leading-tight font-semibold tracking-[-0.02em] text-[#1D1D1F] sm:text-[28px]">
          {featured.name}
        </h2>
        <p className="tnum mt-2 text-lg font-medium text-[#424245]">
          Từ {formatVnd(featured.priceFrom)}
        </p>
        <span className="mt-4 inline-flex items-center gap-1 text-[15px] font-medium text-[#0066CC] group-hover:underline">
          <span>Xem chi tiết</span>
          <CaretRightIcon weight="bold" aria-hidden="true" className="chevron-glide size-3.5 transition-transform duration-150 ease-(--ease-out-expo)" />
        </span>
      </div>
    </Link>
  );
}

async function loadCategories() {
  try {
    const res = await serverApi.GET("/api/catalog/categories");
    const data = res.data;
    if (!data) return null;
    const previews = await Promise.all(
      data.map(async (category) => {
        try {
          const q = new URLSearchParams({ category: category.slug, sort: "newest", size: "1" });
          const prodRes = await serverApi.GET("/api/catalog/products", {
            params: { query: { params: Object.fromEntries(q) as unknown as components["schemas"]["MultiValueMapStringString"] } },
            querySerializer: () => q.toString(),
          });
          return prodRes.data?.items[0]?.thumbnailUrl ?? null;
        } catch {
          return null;
        }
      }),
    );
    return { data, previews };
  } catch {
    return null;
  }
}

async function Categories() {
  const result = await loadCategories();
  if (!result) {
    return <WakeUpNotice message="Không thể tải danh mục sản phẩm." />;
  }
  const { data, previews } = result;

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {data.map((category, index) => {
        const thumb = previews[index];
        return (
          <Link
            key={category.slug}
            href={`/products?category=${encodeURIComponent(category.slug)}`}
            className="group apple-tile-hover flex flex-col overflow-hidden rounded-[18px] border border-transparent bg-canvas-parchment p-4 text-center active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            <div className="relative mb-3 aspect-[4/3] w-full overflow-hidden rounded-[12px] bg-white p-3">
              {thumb && (
                <Image
                  src={thumb}
                  alt=""
                  fill
                  sizes="(max-width: 639px) 45vw, (max-width: 1023px) 30vw, 220px"
                  className="apple-img-zoom object-contain p-2"
                />
              )}
            </div>
            <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground group-hover:text-link">{category.name}</h3>
            <p className="tnum mt-0.5 text-xs text-muted-foreground">{category.productCount} sản phẩm</p>
          </Link>
        );
      })}
    </div>
  );
}

async function loadNewArrivals() {
  try {
    const query = new URLSearchParams({ sort: "newest", size: "8" });
    const { data } = await serverApi.GET("/api/catalog/products", {
      // The generated schema wraps Spring's query map in `params`; the wire API uses flat keys.
      params: { query: { params: Object.fromEntries(query) as unknown as components["schemas"]["MultiValueMapStringString"] } },
      querySerializer: () => query.toString(),
    });
    return data?.items ?? null;
  } catch {
    return null;
  }
}

async function NewArrivals() {
  const items = await loadNewArrivals();
  if (!items) {
    return (
      <p role="status" className="rounded-[18px] border border-border bg-card px-5 py-4 text-sm text-muted-foreground">
        Danh sách sản phẩm sẽ tự hiển thị ngay khi máy chủ khởi động xong.
      </p>
    );
  }
  return <ProductGrid products={items} />;
}

export default function Home() {
  return (
    <main>
      <section aria-labelledby="hero-title" className="border-b border-border bg-canvas-parchment">
        <div className="mx-auto w-full max-w-7xl px-4 pt-14 pb-16 text-center md:px-8 md:pt-20 md:pb-20">
          <h1
            id="hero-title"
            className="mx-auto max-w-4xl text-[36px] leading-[1.07] font-semibold tracking-[-0.025em] text-foreground sm:text-[48px] lg:text-[56px]"
          >
            Công nghệ chính hãng.
            <br className="hidden sm:block" /> Giá minh bạch.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base leading-[1.47] text-ink-secondary sm:text-[17px]">
            Chọn đúng cấu hình laptop, điện thoại, tai nghe và phụ kiện với thông số rõ ràng và tồn kho cập nhật theo thời gian thực.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
            <Link
              href="/products"
              className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-[15px] font-medium text-primary-foreground transition-[background-color,transform] duration-150 ease-(--ease-out-expo) hover:bg-primary-hover active:scale-[0.97] active:bg-primary-press focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              Khám phá
            </Link>
            <Link
              href="/products?sort=newest"
              className="inline-flex h-11 items-center rounded-full border border-primary bg-transparent px-6 text-[15px] font-medium text-link transition-[background-color,transform] duration-150 ease-(--ease-out-expo) hover:bg-primary/6 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              Mới về
            </Link>
          </div>
          <div className="mt-12 md:mt-14">
            <Suspense fallback={<Skeleton className="mx-auto h-72 max-w-4xl rounded-[18px] motion-reduce:animate-none" />}>
              <HeroShowcase />
            </Suspense>
          </div>
        </div>
      </section>

      <div className="bg-surface-black text-white">
        <div className="mx-auto w-full max-w-7xl space-y-12 px-4 py-14 md:px-8 md:py-16">
          <Suspense fallback={null}><FlashSaleSection /></Suspense>
          <section aria-label="Cam kết dịch vụ" className="grid gap-8 border-t border-white/15 pt-10 md:grid-cols-3 md:gap-10">
            {proHighlights.map((item) => (
              <div key={item.title} className="space-y-1.5 text-center md:text-left">
                <h2 className="text-[21px] leading-[1.19] font-semibold tracking-[-0.015em] text-white">
                  {item.title}
                </h2>
                <p className="text-sm leading-relaxed text-[#A1A1A6]">{item.detail}</p>
              </div>
            ))}
          </section>
        </div>
      </div>

      <section aria-labelledby="setup-guides-title" className="bg-background">
        <div className="mx-auto w-full max-w-7xl space-y-6 px-4 pt-16 pb-10 md:px-8 md:pt-20">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h2 id="setup-guides-title" className="text-[28px] leading-[1.14] font-semibold tracking-[-0.02em] text-foreground md:text-[34px]">
              Chọn thiết bị theo nhu cầu
            </h2>
            <Link
              href="/products"
              className="group inline-flex items-center gap-1 text-[15px] font-medium text-link hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span>Tất cả bộ lọc</span>
              <CaretRightIcon weight="bold" aria-hidden="true" className="chevron-glide size-3.5 transition-transform duration-150 ease-(--ease-out-expo)" />
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {showcaseTiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <Link
                  key={tile.title}
                  href={tile.href}
                  className={`group flex min-h-60 flex-col items-center justify-between gap-5 rounded-[18px] px-7 py-10 text-center transition-[background-color,border-color,transform] duration-200 ease-(--ease-out-expo) active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring ${
                    tile.dark
                      ? "bg-surface-tile-dark text-surface-tile-dark-foreground hover:bg-surface-tile-dark/92"
                      : "apple-tile-hover border border-transparent bg-canvas-parchment text-foreground"
                  }`}
                >
                  <div className="flex flex-col items-center gap-3">
                    <span
                      className={`inline-flex size-11 items-center justify-center rounded-full ${
                        tile.dark ? "bg-white/10 text-white" : "bg-white text-foreground"
                      }`}
                    >
                      <Icon weight="regular" aria-hidden="true" className="size-5" />
                    </span>
                    <h3 className="text-2xl leading-tight font-semibold tracking-[-0.02em]">
                      {tile.title}
                    </h3>
                    <p
                      className={`max-w-sm text-[15px] leading-[1.45] ${
                        tile.dark ? "text-[#A1A1A6]" : "text-ink-secondary"
                      }`}
                    >
                      {tile.description}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[15px] font-medium group-hover:underline ${
                      tile.dark ? "text-primary-on-dark" : "text-link"
                    }`}
                  >
                    <span>Xem thiết bị</span>
                    <CaretRightIcon weight="bold" aria-hidden="true" className="chevron-glide size-3.5 transition-transform duration-150 ease-(--ease-out-expo)" />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section aria-labelledby="categories-title" className="bg-background">
        <div className="mx-auto w-full max-w-7xl space-y-6 px-4 pt-10 pb-16 md:px-8 md:pb-20">
          <h2 id="categories-title" className="text-[28px] leading-[1.14] font-semibold tracking-[-0.02em] text-foreground md:text-[34px]">
            Khám phá danh mục
          </h2>
          <Suspense
            fallback={
              <div className="space-y-4">
                <SlowLoadHint />
                <div aria-label="Đang tải danh mục" role="status" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                  {Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-52 rounded-[18px] motion-reduce:animate-none" />)}
                </div>
              </div>
            }
          >
            <Categories />
          </Suspense>
        </div>
      </section>

      <section aria-labelledby="new-title" className="border-y border-border bg-canvas-parchment">
        <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-16 md:px-8 md:py-20">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h2 id="new-title" className="text-[28px] leading-[1.14] font-semibold tracking-[-0.02em] text-foreground md:text-[34px]">
              Mới về
            </h2>
            <Link
              href="/products?sort=newest"
              className="group inline-flex items-center gap-1 text-[15px] font-medium text-link hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span>Xem tất cả</span>
              <CaretRightIcon weight="bold" aria-hidden="true" className="chevron-glide size-3.5 transition-transform duration-150 ease-(--ease-out-expo)" />
            </Link>
          </div>
          <Suspense fallback={<ProductGridSkeleton count={8} />}>
            <NewArrivals />
          </Suspense>
        </div>
      </section>

      <section aria-labelledby="standards-title" className="bg-background">
        <div className="mx-auto w-full max-w-7xl space-y-10 px-4 py-16 md:px-8 md:py-20">
          <div className="max-w-2xl space-y-3">
            <h2 id="standards-title" className="text-[28px] leading-[1.14] font-semibold tracking-[-0.02em] text-foreground md:text-[34px]">
              Mua đúng cấu hình. Không chi phí ẩn.
            </h2>
            <p className="text-[15px] leading-[1.5] text-ink-secondary">
              Mọi sản phẩm trên TechNest được kiểm tra thông số, tồn kho theo từng biến thể và quy trình đặt hàng rõ ràng từ lúc chọn máy đến khi bảo hành.
            </p>
          </div>
          <div className="grid gap-8 border-t border-border pt-8 sm:grid-cols-2 lg:grid-cols-4">
            {buyingStandards.map((item, index) => (
              <div key={item.title} className="space-y-1.5">
                <p className="tnum font-mono text-[11px] text-muted-foreground">
                  {String(index + 1).padStart(2, "0")}
                </p>
                <h3 className="text-[15px] font-semibold text-foreground">{item.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{item.detail}</p>
              </div>
            ))}
          </div>
          <div>
            <Link
              href="/products"
              className="group inline-flex items-center gap-1 text-[15px] font-medium text-link hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span>Xem toàn bộ sản phẩm</span>
              <CaretRightIcon weight="bold" aria-hidden="true" className="chevron-glide size-3.5 transition-transform duration-150 ease-(--ease-out-expo)" />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
