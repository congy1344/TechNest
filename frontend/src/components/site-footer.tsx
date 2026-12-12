import Link from "next/link";
import { CpuIcon, CreditCardIcon, SealCheckIcon, ShieldCheckIcon } from "@phosphor-icons/react/ssr";
import { Badge } from "@/components/ui/badge";

const categoryLinks = [
  { href: "/products?category=laptop", label: "Laptop" },
  { href: "/products?category=dien-thoai", label: "Điện thoại" },
  { href: "/products?category=tai-nghe", label: "Tai nghe" },
  { href: "/products?category=dong-ho", label: "Đồng hồ" },
  { href: "/products?category=phu-kien", label: "Phụ kiện" },
];

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border/80 bg-card/60">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-10 md:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2">
            <Link href="/" className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight">
              <span
                aria-hidden="true"
                className="flex size-8 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-2xs"
              >
                <CpuIcon weight="duotone" className="size-4" />
              </span>
              <span>TechNest</span>
            </Link>
            <p className="max-w-sm text-sm text-muted-foreground">
              Thiết bị công nghệ chính hãng, minh bạch thông số và chính sách bảo hành rõ ràng.
            </p>
          </div>
          <nav aria-label="Danh mục chân trang" className="flex flex-wrap gap-2">
            {categoryLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex h-9 items-center rounded-full border border-border/80 bg-background px-3.5 text-sm font-medium text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex flex-col justify-between gap-4 border-t border-border/70 pt-6 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary" className="gap-1.5">
              <SealCheckIcon weight="duotone" aria-hidden="true" className="text-accent-foreground" />
              Chính hãng 100%
            </Badge>
            <Badge variant="secondary" className="gap-1.5">
              <ShieldCheckIcon weight="duotone" aria-hidden="true" className="text-emerald-600 dark:text-emerald-400" />
              Bảo hành 24 tháng
            </Badge>
            <Badge variant="secondary" className="gap-1.5">
              <CreditCardIcon weight="duotone" aria-hidden="true" className="text-muted-foreground" />
              VNPay &amp; COD
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">© 2026 TechNest. Hệ thống bán lẻ công nghệ trực tuyến.</p>
        </div>
      </div>
    </footer>
  );
}
