import { ViewTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRightIcon } from "@phosphor-icons/react/ssr";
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
      className="group surface-card surface-card-hover flex min-w-0 flex-col overflow-hidden text-card-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <div className="relative aspect-square overflow-hidden bg-muted">
        <ViewTransition name={`product-image-${product.slug}`} share="product-image" default="none">
          <div className="relative size-full">
            {/* Decorative: the product name is already the link's text, so an alt would be read twice. */}
            <Image
              src={product.thumbnailUrl}
              alt=""
              fill
              sizes="(max-width: 639px) calc((100vw - 48px) / 2), (max-width: 1023px) 33vw, (max-width: 1279px) 25vw, 288px"
              priority={priority}
              className={`object-cover transition-transform duration-300 ease-(--ease-spring) motion-safe:group-hover:scale-[1.04] motion-reduce:transition-none ${product.inStock ? "" : "opacity-45 grayscale-[30%]"}`}
            />
          </div>
        </ViewTransition>
        {discount !== null && (
          <Badge variant="discount" className="absolute top-3 left-3 font-mono">
            -{discount}%
          </Badge>
        )}
        {!product.inStock && (
          <Badge variant="discount" className="absolute right-3 bottom-3">
            Hết hàng
          </Badge>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{product.brandName}</p>
        <h3 className="mt-1.5 line-clamp-2 min-h-12 text-base leading-6 font-semibold tracking-tight transition-colors group-hover:text-accent-foreground">
          {product.name}
        </h3>
        <div className="mt-4 flex items-end justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
              {product.hasPriceRange && <span className="text-xs font-medium text-muted-foreground">Từ</span>}
              <span className="font-mono text-base font-bold tracking-tight tabular-nums">{formatVnd(product.priceFrom)}</span>
            </div>
            <p className="mt-0.5 min-h-4 font-mono text-xs text-muted-foreground">
              {compareAt !== null && <del className="tabular-nums">{formatVnd(compareAt)}</del>}
            </p>
          </div>
          <span
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-[transform,background-color,color] duration-200 ease-(--ease-spring) group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:bg-primary group-hover:text-primary-foreground"
          >
            <ArrowUpRightIcon weight="bold" className="size-3.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}
