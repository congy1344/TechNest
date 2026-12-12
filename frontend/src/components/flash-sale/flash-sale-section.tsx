"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRightIcon, LightningIcon } from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { IconBadge } from "@/components/ui/icon-badge";
import { FlashSaleCountdown, FlashSaleProgress } from "./flash-sale-status";
import { useFlashSales, useFlashSaleClock, type FlashSale } from "@/lib/flash-sale/use-flash-sales";
import { formatVnd } from "@/lib/format";

function Sale({ sale }: { sale: FlashSale }) {
  const clock = useFlashSaleClock(sale);
  return (
    <section
      aria-labelledby={`flash-sale-${sale.id}`}
      className="min-w-0 rounded-[28px] bg-gradient-to-b from-red-500/[0.055] via-red-500/[0.02] to-transparent p-1.5 ring-1 ring-red-500/18"
    >
      <div className="space-y-6 rounded-[22px] bg-card/85 p-5 ring-1 ring-border/75 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <IconBadge tone="flash" size="md">
              <LightningIcon weight="fill" />
            </IconBadge>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 id={`flash-sale-${sale.id}`} className="text-2xl font-bold tracking-tight md:text-[30px]">
                  Flash sale
                </h2>
                {!clock.ended && (
                  <Badge variant={clock.upcoming ? "warning" : "flash"} className="gap-1.5">
                    {!clock.upcoming && <span aria-hidden="true" className="size-1.5 rounded-full bg-white animate-live-dot" />}
                    {clock.upcoming ? "Sắp diễn ra" : "Đang diễn ra"}
                  </Badge>
                )}
              </div>
              <p className="text-sm wrap-anywhere text-muted-foreground">{sale.name}</p>
            </div>
          </div>
          <FlashSaleCountdown {...clock} />
        </div>
        <div className="grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
          {sale.items.map((item) => {
            const discount = Math.round((item.originalPrice - item.salePrice) / item.originalPrice * 100);
            const soldOut = item.sold >= item.quota;
            return (
              <Link
                key={item.id}
                href={`/products/${item.productSlug}?variant=${item.variantId}`}
                className="group surface-card surface-card-hover flex min-w-0 flex-col overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
              >
                <div className="relative aspect-square overflow-hidden bg-muted">
                  {item.thumbnailUrl && (
                    <Image
                      src={item.thumbnailUrl}
                      alt=""
                      fill
                      sizes="(max-width: 639px) 45vw, (max-width: 1023px) 44vw, 288px"
                      className={`object-cover transition-transform duration-300 ease-(--ease-spring) motion-safe:group-hover:scale-[1.04] motion-reduce:transition-none ${clock.ended || soldOut ? "opacity-60" : ""}`}
                    />
                  )}
                  <Badge variant="flash" className="absolute top-3 left-3">
                    <LightningIcon weight="fill" aria-hidden="true" />
                    -{discount}%
                  </Badge>
                  {(clock.ended || soldOut) && (
                    <Badge variant="discount" className="absolute right-3 bottom-3">
                      {clock.ended ? "Đã kết thúc" : "Hết suất"}
                    </Badge>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-3 p-3.5 sm:p-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="line-clamp-2 font-semibold tracking-tight wrap-anywhere group-hover:text-accent-foreground">
                      {item.productName}
                    </h3>
                    <p className="text-xs wrap-anywhere text-muted-foreground">{item.variantName}</p>
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="font-mono text-base font-bold tabular-nums wrap-anywhere text-red-600 dark:text-red-400">
                        {formatVnd(item.salePrice)}
                      </p>
                      <del className="block font-mono text-xs tabular-nums wrap-anywhere text-muted-foreground">
                        {formatVnd(item.originalPrice)}
                      </del>
                    </div>
                    <span
                      aria-hidden="true"
                      className="hidden size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors group-hover:bg-red-500/12 group-hover:text-red-600 sm:inline-flex dark:group-hover:text-red-400"
                    >
                      <ArrowUpRightIcon weight="bold" className="size-3.5" />
                    </span>
                  </div>
                  <FlashSaleProgress item={item} />
                  {(clock.ended || soldOut) && (
                    <Badge variant="destructive" className="w-fit">
                      {clock.ended ? "Flash sale đã kết thúc" : "Đã hết suất"}
                    </Badge>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function FlashSaleSection() {
  const { data } = useFlashSales();
  if (!data?.length) return null;
  return <div className="min-w-0 space-y-12">{data.map((sale) => <Sale key={sale.id} sale={sale} />)}</div>;
}
