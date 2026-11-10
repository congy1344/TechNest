import Link from "next/link";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react/ssr";
import { toSearchParams, type CatalogFilters } from "@/lib/catalog/filters";

export function Pagination({ filters, page, totalPages }: { filters: CatalogFilters; page: number; totalPages: number }) {
  if (totalPages <= 1) return null;
  const pages = [...new Set([0, page - 1, page, page + 1, totalPages - 1])].filter((value) => value >= 0 && value < totalPages).sort((a, b) => a - b);
  function href(value: number) {
    const params = toSearchParams(filters);
    params.set("page", String(value));
    return `/products?${params}`;
  }
  const linkClass = "inline-flex size-11 shrink-0 items-center justify-center rounded-full border text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

  return (
    <nav aria-label="Phân trang sản phẩm" className="flex flex-wrap items-center justify-center gap-2 pt-8">
      {page > 0 && <Link href={href(page - 1)} aria-label="Trang trước" className={linkClass}><CaretLeftIcon weight="regular" aria-hidden="true" className="size-4" /></Link>}
      {pages.map((value, index) => (
        <span key={value} className="inline-flex items-center gap-2">
          {index > 0 && value - pages[index - 1] > 1 && <span aria-hidden="true" className="text-muted-foreground">…</span>}
          <Link href={href(value)} aria-label={`Trang ${value + 1}`} aria-current={value === page ? "page" : undefined} className={`${linkClass} ${value === page ? "border-accent-foreground bg-accent text-accent-foreground" : ""}`}>{value + 1}</Link>
        </span>
      ))}
      {page < totalPages - 1 && <Link href={href(page + 1)} aria-label="Trang sau" className={linkClass}><CaretRightIcon weight="regular" aria-hidden="true" className="size-4" /></Link>}
    </nav>
  );
}
