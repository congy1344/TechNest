"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRightIcon, LightningIcon } from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { FlashSaleCountdown, FlashSaleProgress } from "./flash-sale-status";
import { useFlashSales, useFlashSaleClock, type FlashSale } from "@/lib/flash-sale/use-flash-sales";
import { formatVnd } from "@/lib/format";

function Sale({ sale }: { sale: FlashSale }) {
  const clock = useFlashSaleClock(sale);
  return (
    <section
      aria-labelledby={`flash-sale-${sale.id}`}
      className="min-w-0 space-y-6 border-t-2 border-foreground pt-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            {!clock.ended && (
              <Badge variant={clock.upcoming ? "warning" : "flash"} className="gap-1.5">
                {!clock.upcoming && <span aria-hidden="true" className="size-1.5 rounded-[1px] bg-white animate-live-dot" />}
                {clock.upcoming ? "Sắp diễn ra" : "Đang diễn ra"}
              </Badge>
            )}
            <span className="font-mono text-[11px] font-semibold tracking-wider text-muted-foreground uppercase wrap-anywhere">
              {sale.name}
            </span>
          </div>
          <h2 id={`flash-sale-${sale.id}`} className="flex items-center gap-2 text-2xl font-bold tracking-tight md:text-[32px]">
            <LightningIcon weight="fill" aria-hidden="true" className="size-6 shrink-0 text-[#E63900] dark:text-[#FF5526]" />
            <span>Flash sale</span>
          </h2>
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
              className="group flex min-w-0 flex-col overflow-hidden rounded-[4px] border border-border bg-card text-card-foreground transition-colors duration-150 hover:border-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              <div className="studio-stage relative aspect-square overflow-hidden">
                {item.thumbnailUrl && (
                  <Image
                    src={item.thumbnailUrl}
                    alt=""
                    fill
                    sizes="(max-width: 639px) 45vw, (max-width: 1023px) 44vw, 288px"
                    className={`object-cover transition-transform duration-300 ease-(--ease-spring) motion-safe:group-hover:scale-[1.03] motion-reduce:transition-none ${clock.ended || soldOut ? "opacity-55" : ""}`}
                  />
                )}
                <Badge variant="flash" className="absolute top-2.5 left-2.5">
                  -{discount}%
                </Badge>
                {(clock.ended || soldOut) && (
                  <Badge variant="default" className="absolute right-2.5 bottom-2.5">
                    {clock.ended ? "Đã kết thúc" : "Hết suất"}
                  </Badge>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="line-clamp-2 font-semibold tracking-tight wrap-anywhere transition-colors group-hover:text-[#E63900] dark:group-hover:text-[#FF5526]">
                    {item.productName}
                  </h3>
                  <p className="text-xs wrap-anywhere text-muted-foreground">{item.variantName}</p>
                </div>
                <div className="flex items-end justify-between gap-2 border-t border-border/70 pt-3">
                  <div className="space-y-0.5">
                    <p className="font-mono text-base font-bold tabular-nums wrap-anywhere text-[#E63900] dark:text-[#FF5526]">
                      {formatVnd(item.salePrice)}
                    </p>
                    <del className="block font-mono text-xs tabular-nums wrap-anywhere text-muted-foreground">
                      {formatVnd(item.originalPrice)}
                    </del>
                  </div>
                  <ArrowUpRightIcon weight="bold" aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-(--ease-spring) group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground" />
                </div>
                <FlashSaleProgress item={item} />
                {(clock.ended || soldOut) && (
                  <p className="font-mono text-xs font-semibold text-destructive uppercase">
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
