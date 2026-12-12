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
    <Link
      href={`/products/${product.slug}`}
      prefetch={true}
      className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground transition-[transform,box-shadow,border-color] duration-200 ease-(--ease-spring) hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <div className="relative aspect-square overflow-hidden bg-white p-4">
        <ViewTransition name={`product-image-${product.slug}`} share="product-image" default="none">
          <div className="relative size-full">
            {/* Decorative: the product name is already the link's text, so an alt would be read twice. */}
            <Image
              src={product.thumbnailUrl}
              alt=""
              fill
              sizes="(max-width: 639px) calc((100vw - 48px) / 2), (max-width: 1023px) 33vw, (max-width: 1279px) 25vw, 288px"
              priority={priority}
              className={`object-contain p-3 transition-transform duration-300 ease-(--ease-spring) motion-safe:group-hover:scale-105 motion-reduce:transition-none ${product.inStock ? "" : "opacity-45 grayscale-[35%]"}`}
            />
          </div>
        </ViewTransition>
        {discount !== null && (
          <Badge variant="discount" className="absolute top-2.5 left-2.5">
            -{discount}%
          </Badge>
        )}
        {!product.inStock && (
          <Badge variant="secondary" className="absolute right-2.5 bottom-2.5">
            Hết hàng
          </Badge>
        )}
      </div>
      <div className="flex flex-1 flex-col border-t border-border/60 p-4">
        <p className="text-xs font-medium text-muted-foreground">{product.brandName}</p>
        <h3 className="mt-1.5 line-clamp-2 min-h-12 text-base leading-6 font-semibold tracking-tight transition-colors group-hover:text-primary">
          {product.name}
        </h3>
        <div className="mt-4">
          <div className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
            {product.hasPriceRange && <span className="text-xs text-muted-foreground">Từ</span>}
            <span className="text-base font-bold tracking-tight tabular-nums">{formatVnd(product.priceFrom)}</span>
          </div>
          <p className="mt-0.5 min-h-4 text-xs text-muted-foreground">
            {compareAt !== null && <del className="tabular-nums">{formatVnd(compareAt)}</del>}
          </p>
        </div>
      </div>
    </Link>
  );
}
