import { ViewTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import type { components } from "@/lib/api/schema";
import { formatVnd } from "@/lib/format";

export function ProductCard({ product, priority = false }: { product: components["schemas"]["ProductCard"]; priority?: boolean }) {
  const compareAt = product.compareAtPrice;
  const discount = compareAt && compareAt > product.priceFrom
    ? Math.round((compareAt - product.priceFrom) / compareAt * 100)
    : null;

  return (
    <Link href={`/products/${product.slug}`} prefetch={true} className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-card text-card-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
      <div className="relative aspect-square overflow-hidden bg-muted">
        <ViewTransition name={`product-image-${product.slug}`} share="product-image" default="none">
          <div className="relative size-full">
            {/* Decorative: the product name is already the link's text, so an alt would be read twice. */}
            <Image src={product.thumbnailUrl} alt="" fill sizes="(max-width: 639px) calc((100vw - 48px) / 2), (max-width: 1023px) 33vw, (max-width: 1279px) 25vw, 288px" priority={priority} className={`object-cover transition-transform duration-(--duration-base) ease-(--ease-out-soft) motion-safe:group-hover:scale-[1.03] motion-reduce:transition-none ${product.inStock ? "" : "opacity-40"}`} />
          </div>
        </ViewTransition>
        {discount !== null && <Badge className="absolute top-3 left-3 rounded-full bg-accent px-3 py-1 text-accent-foreground transition-none">-{discount}%</Badge>}
        {!product.inStock && <Badge className="absolute right-3 bottom-3 rounded-full bg-background px-3 py-1 text-foreground transition-none">Hết hàng</Badge>}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs text-muted-foreground">{product.brandName}</p>
        <h3 className="mt-2 line-clamp-2 min-h-12 text-base leading-6 font-medium">{product.name}</h3>
        <div className="mt-4 flex flex-wrap items-baseline gap-x-1 text-sm">
          {product.hasPriceRange && <span className="text-muted-foreground">Từ</span>}
          <span className="font-bold tabular-nums">{formatVnd(product.priceFrom)}</span>
        </div>
        <p className="mt-1 min-h-5 text-xs text-muted-foreground">{compareAt !== null && <del className="tabular-nums">{formatVnd(compareAt)}</del>}</p>
      </div>
    </Link>
  );
}
