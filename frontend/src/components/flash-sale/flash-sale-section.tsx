"use client";

import Image from "next/image";
import Link from "next/link";
import { LightningIcon } from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { FlashSaleCountdown, FlashSaleProgress } from "./flash-sale-status";
import { useFlashSales, useFlashSaleClock, type FlashSale } from "@/lib/flash-sale/use-flash-sales";
import { formatVnd } from "@/lib/format";

function Sale({ sale }: { sale: FlashSale }) {
  const clock = useFlashSaleClock(sale);
  return (
    <section
      aria-labelledby={`flash-sale-${sale.id}`}
      className="min-w-0 space-y-6 rounded-2xl border border-[#B83227]/20 bg-card p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id={`flash-sale-${sale.id}`} className="flex items-center gap-2 text-2xl font-bold tracking-tight">
              <LightningIcon weight="fill" aria-hidden="true" className="size-6 shrink-0 text-[#B83227] dark:text-[#EF6458]" />
              <span>Flash sale</span>
            </h2>
            {!clock.ended && (
              <Badge variant={clock.upcoming ? "warning" : "flash"}>
                {clock.upcoming ? "Sắp diễn ra" : "Đang diễn ra"}
              </Badge>
            )}
          </div>
          <p className="text-sm wrap-anywhere text-muted-foreground">{sale.name}</p>
        </div>
        <FlashSaleCountdown {...clock} />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {sale.items.map((item) => {
          const discount = Math.round((item.originalPrice - item.salePrice) / item.originalPrice * 100);
          const soldOut = item.sold >= item.quota;
          return (
            <Link
              key={item.id}
              href={`/products/${item.productSlug}?variant=${item.variantId}`}
              className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground transition-[transform,box-shadow,border-color] duration-200 ease-(--ease-spring) hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              <div className="relative aspect-square overflow-hidden bg-white p-4">
                {item.thumbnailUrl && (
                  <Image
                    src={item.thumbnailUrl}
                    alt=""
                    fill
                    sizes="(max-width: 639px) 45vw, (max-width: 1023px) 44vw, 288px"
                    className={`object-contain p-3 transition-transform duration-300 ease-(--ease-spring) motion-safe:group-hover:scale-105 motion-reduce:transition-none ${clock.ended || soldOut ? "opacity-55" : ""}`}
                  />
                )}
                <Badge variant="discount" className="absolute top-2.5 left-2.5">
                  -{discount}%
                </Badge>
                {(clock.ended || soldOut) && (
                  <Badge variant="secondary" className="absolute right-2.5 bottom-2.5">
                    {clock.ended ? "Đã kết thúc" : "Hết suất"}
                  </Badge>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-3 border-t border-border/60 p-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="line-clamp-2 font-semibold tracking-tight wrap-anywhere group-hover:text-primary">
                    {item.productName}
                  </h3>
                  <p className="text-xs wrap-anywhere text-muted-foreground">{item.variantName}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-base font-bold tabular-nums wrap-anywhere text-[#B83227] dark:text-[#EF6458]">
                    {formatVnd(item.salePrice)}
                  </p>
                  <del className="block text-xs tabular-nums wrap-anywhere text-muted-foreground">
                    {formatVnd(item.originalPrice)}
                  </del>
                </div>
                <FlashSaleProgress item={item} />
                {(clock.ended || soldOut) && (
                  <p className="text-xs font-medium text-destructive">
                    {clock.ended ? "Flash sale đã kết thúc" : "Đã hết suất"}
                  </p>
                )}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function FlashSaleSection() {
  const { data } = useFlashSales();
  if (!data?.length) return null;
  return <div className="min-w-0 space-y-12">{data.map((sale) => <Sale key={sale.id} sale={sale} />)}</div>;
}
