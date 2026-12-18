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
      className="group apple-tile-hover flex min-w-0 flex-col overflow-hidden rounded-[18px] border border-border/70 bg-card text-card-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <div className="studio-stage relative aspect-square overflow-hidden p-4">
        <ViewTransition name={`product-image-${product.slug}`} share="product-image" default="none">
          <div className="relative size-full">
            {/* Decorative: the product name is already the link's text, so an alt would be read twice. */}
            <Image
              src={product.thumbnailUrl}
              alt=""
              fill
              sizes="(max-width: 639px) calc((100vw - 48px) / 2), (max-width: 1023px) 33vw, (max-width: 1279px) 25vw, 288px"
              priority={priority}
              className={`object-contain p-3 transition-transform duration-300 ease-(--ease-out-expo) motion-safe:group-hover:scale-105 motion-reduce:transition-none ${product.inStock ? "" : "opacity-45 grayscale-[35%]"}`}
            />
          </div>
        </ViewTransition>
        {discount !== null && (
          <Badge variant="discount" className="absolute top-3 left-3">
            -{discount}%
          </Badge>
        )}
        {!product.inStock && (
          <Badge variant="secondary" className="absolute right-3 bottom-3">
            Hết hàng
          </Badge>
        )}
      </div>
      <div className="flex flex-1 flex-col border-t border-border p-4">
        <p className="text-xs text-muted-foreground">{product.brandName}</p>
        <h3 className="mt-1 line-clamp-2 min-h-12 text-base leading-6 font-semibold tracking-[-0.015em] transition-colors group-hover:text-link">
          {product.name}
        </h3>
        <div className="mt-3">
          <div className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
            {product.hasPriceRange && <span className="text-xs text-muted-foreground">Từ</span>}
            <span className="tnum text-base font-semibold tracking-tight text-foreground">{formatVnd(product.priceFrom)}</span>
          </div>
          <p className="tnum mt-0.5 min-h-4 text-xs text-muted-foreground">
            {compareAt !== null && <del>{formatVnd(compareAt)}</del>}
          </p>
        </div>
      </div>
    </Link>
  );
}
