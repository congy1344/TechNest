import Link from "next/link";

const categoryLinks = [
  { href: "/products?category=laptop", label: "Laptop" },
  { href: "/products?category=dien-thoai", label: "Điện thoại" },
  { href: "/products?category=tai-nghe", label: "Tai nghe" },
  { href: "/products?category=dong-ho", label: "Đồng hồ" },
  { href: "/products?category=phu-kien", label: "Phụ kiện" },
];

const accountLinks = [
  { href: "/products", label: "Tất cả sản phẩm" },
  { href: "/cart", label: "Giỏ hàng" },
  { href: "/account", label: "Tài khoản" },
  { href: "/account/orders", label: "Đơn hàng của tôi" },
];

const highlightLinks = [
  { href: "/products?sort=newest", label: "Hàng mới về" },
  { href: "/products?sort=price_asc", label: "Giá từ thấp đến cao" },
  { href: "/products?sort=price_desc", label: "Cấu hình cao cấp" },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-canvas-parchment text-xs text-muted-foreground">
      <div className="mx-auto max-w-7xl px-4 py-14 md:px-8">
        <div className="grid gap-10 border-b border-border pb-12 sm:grid-cols-2 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-4">
            <Link href="/" className="inline-flex items-center text-[17px] font-semibold tracking-[-0.025em] text-foreground">
              TechNest
            </Link>
            <p className="max-w-xs leading-relaxed">
              Cửa hàng thiết bị công nghệ chính hãng, niêm yết giá rõ ràng và bảo hành theo tiêu chuẩn hãng.
            </p>
            <p className="text-xs">
              Nhấn <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[11px] text-foreground">⌘K</kbd> để tìm nhanh sản phẩm.
            </p>
          </div>

          <div className="space-y-3 lg:col-span-2">
            <p className="font-semibold text-foreground">Danh mục</p>
            <nav aria-label="Danh mục chân trang" className="flex flex-col gap-2">
              {categoryLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="w-fit transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="space-y-3 lg:col-span-2">
            <p className="font-semibold text-foreground">Khám phá</p>
            <nav aria-label="Khám phá chân trang" className="flex flex-col gap-2">
              {highlightLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="w-fit transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="space-y-3 lg:col-span-2">
            <p className="font-semibold text-foreground">Tài khoản</p>
            <nav aria-label="Điều hướng chân trang" className="flex flex-col gap-2">
              {accountLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="w-fit transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="space-y-3 lg:col-span-2">
            <p className="font-semibold text-foreground">Chính sách</p>
            <ul className="space-y-2">
              <li>Chính hãng nguyên hộp</li>
              <li>Bảo hành 24 tháng</li>
              <li>VNPay hoặc COD</li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 pt-6 text-xs sm:flex-row sm:items-center">
          <p>TechNest, hệ thống bán lẻ công nghệ trực tuyến.</p>
          <p>TP. Hồ Chí Minh, Việt Nam</p>
        </div>
      </div>
    </footer>
  );
}
