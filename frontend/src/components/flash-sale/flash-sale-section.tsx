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
    <section aria-labelledby={`flash-sale-${sale.id}`} className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <h2 id={`flash-sale-${sale.id}`} className="flex items-center gap-2 text-2xl font-bold tracking-tight md:text-[32px]"><LightningIcon weight="fill" aria-hidden="true" className="size-6 shrink-0 text-destructive" />Flash sale</h2>
          <p className="text-sm wrap-anywhere text-muted-foreground">{sale.name}</p>
        </div>
        <FlashSaleCountdown {...clock} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
        {sale.items.map((item) => (
          <Link key={item.id} href={`/products/${item.productSlug}?variant=${item.variantId}`} className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
            <div className="relative aspect-square overflow-hidden bg-muted">
              {item.thumbnailUrl && <Image src={item.thumbnailUrl} alt="" fill sizes="(max-width: 639px) 45vw, (max-width: 1023px) 44vw, 288px" className="object-cover transition-transform duration-(--duration-base) ease-(--ease-out-soft) motion-safe:group-hover:scale-[1.03] motion-reduce:transition-none" />}
              <Badge className="absolute top-3 left-3 rounded-full bg-accent px-3 py-1 text-accent-foreground transition-none">-{Math.round((item.originalPrice - item.salePrice) / item.originalPrice * 100)}%</Badge>
            </div>
            <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4">
              <div className="min-w-0 flex-1 space-y-1">
                <h3 className="line-clamp-2 font-medium wrap-anywhere">{item.productName}</h3>
                <p className="text-xs wrap-anywhere text-muted-foreground">{item.variantName}</p>
              </div>
              <div className="space-y-1">
                <p className="font-bold tabular-nums wrap-anywhere text-destructive">{formatVnd(item.salePrice)}</p>
                <del className="text-xs tabular-nums wrap-anywhere text-muted-foreground">{formatVnd(item.originalPrice)}</del>
              </div>
              <FlashSaleProgress item={item} />
              {(clock.ended || item.sold >= item.quota) && <p className="text-sm font-medium text-destructive">{clock.ended ? "Flash sale đã kết thúc" : "Đã hết suất"}</p>}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function FlashSaleSection() {
  const { data } = useFlashSales();
  if (!data?.length) return null;
  return <div className="min-w-0 space-y-12">{data.map((sale) => <Sale key={sale.id} sale={sale} />)}</div>;
}
