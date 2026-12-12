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
    <footer className="mt-20 border-t border-border bg-secondary/40">
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <div className="grid gap-8 border-b border-border pb-10 md:grid-cols-12">
          <div className="space-y-3 md:col-span-5">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-[3px] bg-foreground font-mono text-[11px] font-bold tracking-tighter text-background">
                TN
              </span>
              <span className="inline-flex items-baseline gap-1 text-sm font-bold tracking-[0.14em] uppercase">
                TechNest
                <span aria-hidden="true" className="inline-block size-1.5 rounded-[1px] bg-[#E63900]" />
              </span>
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              Thiết bị công nghệ chính hãng, thông số kỹ thuật đầy đủ và giá bán niêm yết minh bạch.
            </p>
          </div>
          <div className="space-y-3 md:col-span-4">
            <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">Danh mục</p>
            <nav aria-label="Danh mục chân trang" className="flex flex-wrap gap-2">
              {categoryLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex h-8 items-center rounded-[3px] border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:border-foreground hover:bg-foreground hover:text-background focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="space-y-2 md:col-span-3">
            <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">Cam kết</p>
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              <li>01 · Chính hãng 100%, nguyên seal</li>
              <li>02 · Bảo hành tiêu chuẩn 24 tháng</li>
              <li>03 · Thanh toán VNPay &amp; COD toàn quốc</li>
            </ul>
          </div>
        </div>
        <div className="flex flex-col justify-between gap-3 pt-6 font-mono text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>© 2026 TECHNEST HARDWARE STORE.</p>
          <p>HỒ CHÍ MINH · VIỆT NAM</p>
        </div>
      </div>
    </footer>
  );
}
