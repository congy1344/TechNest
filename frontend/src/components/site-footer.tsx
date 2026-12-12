import Link from "next/link";

const categoryLinks = [
  { href: "/products?category=laptop", label: "Laptop" },
  { href: "/products?category=dien-thoai", label: "Điện thoại" },
  { href: "/products?category=tai-nghe", label: "Tai nghe" },
  { href: "/products?category=dong-ho", label: "Đồng hồ" },
  { href: "/products?category=phu-kien", label: "Phụ kiện" },
];

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-border bg-card/70">
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <div className="grid gap-8 border-b border-border pb-10 md:grid-cols-12">
          <div className="space-y-3 md:col-span-5">
            <Link href="/" className="inline-flex items-center text-lg font-bold tracking-[-0.03em]">
              <span>Tech</span>
              <span className="text-primary">Nest</span>
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              Cửa hàng thiết bị công nghệ chính hãng, niêm yết giá rõ ràng và bảo hành theo tiêu chuẩn hãng.
            </p>
          </div>
          <div className="space-y-3 md:col-span-4">
            <p className="text-sm font-semibold">Danh mục</p>
            <nav aria-label="Danh mục chân trang" className="flex flex-wrap gap-2">
              {categoryLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="space-y-2 md:col-span-3">
            <p className="text-sm font-semibold">Chính sách mua hàng</p>
            <ul className="space-y-1.5 text-sm text-muted-foreground">
              <li>Sản phẩm chính hãng nguyên hộp</li>
              <li>Bảo hành tiêu chuẩn 24 tháng</li>
              <li>Thanh toán VNPay hoặc COD</li>
            </ul>
          </div>
        </div>
        <div className="flex flex-col justify-between gap-2 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>TechNest, hệ thống bán lẻ công nghệ trực tuyến.</p>
          <p>TP. Hồ Chí Minh, Việt Nam</p>
        </div>
      </div>
    </footer>
  );
}
