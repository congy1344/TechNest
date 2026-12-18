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
      className="min-w-0 space-y-6 rounded-[18px] bg-surface-tile-dark p-6 text-white sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/12 pb-5">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id={`flash-sale-${sale.id}`} className="flex items-center gap-2 text-2xl font-semibold tracking-[-0.02em] text-white sm:text-[28px]">
              <LightningIcon weight="fill" aria-hidden="true" className="size-5 shrink-0 text-ruby-bright" />
              <span>Flash sale</span>
            </h2>
            {!clock.ended && (
              <Badge variant={clock.upcoming ? "warning" : "flash"}>
                {clock.upcoming ? "Sắp diễn ra" : "Đang diễn ra"}
              </Badge>
            )}
          </div>
          <p className="text-sm wrap-anywhere text-[#A1A1A6]">{sale.name}</p>
        </div>
        <FlashSaleCountdown {...clock} tone="dark" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {sale.items.map((item) => {
          const discount = Math.round((item.originalPrice - item.salePrice) / item.originalPrice * 100);
          const soldOut = item.sold >= item.quota;
          return (
            <Link
              key={item.id}
              href={`/products/${item.productSlug}?variant=${item.variantId}`}
              className="group flex min-w-0 flex-col overflow-hidden rounded-[18px] border border-border/70 bg-card text-card-foreground transition-transform duration-200 ease-(--ease-out-expo) motion-safe:hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ruby-bright"
            >
              <div className="relative aspect-square overflow-hidden bg-white p-4">
                {item.thumbnailUrl && (
                  <Image
                    src={item.thumbnailUrl}
                    alt=""
                    fill
                    sizes="(max-width: 639px) 45vw, (max-width: 1023px) 44vw, 288px"
                    className={`object-contain p-3 transition-transform duration-300 ease-(--ease-out-expo) motion-safe:group-hover:scale-105 motion-reduce:transition-none ${clock.ended || soldOut ? "opacity-55" : ""}`}
                  />
                )}
                <Badge variant="discount" className="absolute top-3 left-3">
                  -{discount}%
                </Badge>
                {(clock.ended || soldOut) && (
                  <Badge variant="secondary" className="absolute right-3 bottom-3">
                    {clock.ended ? "Đã kết thúc" : "Hết suất"}
                  </Badge>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-3 border-t border-border p-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="line-clamp-2 text-sm font-semibold tracking-[-0.015em] wrap-anywhere group-hover:text-link sm:text-base">
                    {item.productName}
                  </h3>
                  <p className="text-xs wrap-anywhere text-muted-foreground">{item.variantName}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="tnum text-base font-semibold wrap-anywhere text-ruby dark:text-ruby-bright">
                    {formatVnd(item.salePrice)}
                  </p>
                  <del className="tnum block text-xs wrap-anywhere text-muted-foreground">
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
