"use client";

import Link from "next/link";
import { ArrowRightIcon, LightningIcon } from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FlashSaleCountdown, FlashSaleProgress } from "./flash-sale-status";
import { useAuth } from "@/lib/auth/auth-provider";
import { useFlashSaleClock, type FlashSale, type FlashSaleItem } from "@/lib/flash-sale/use-flash-sales";
import { formatVnd } from "@/lib/format";

export function FlashSaleBox({ sale, item }: { sale: FlashSale; item: FlashSaleItem }) {
  const { status } = useAuth();
  const clock = useFlashSaleClock(sale);
  const checkoutUrl = `/checkout?flashSaleItemId=${item.id}&quantity=1`;
  const href = status === "guest" ? `/login?next=${encodeURIComponent(checkoutUrl)}` : checkoutUrl;
  const reason = clock.ended ? "Flash sale đã kết thúc" : item.sold >= item.quota ? "Đã hết suất" : clock.upcoming ? "Flash sale chưa bắt đầu" : null;
  const disabled = Boolean(reason) || clock.remaining === null || status === "loading";
  const discount = Math.round((item.originalPrice - item.salePrice) / item.originalPrice * 100);

  return (
    <section
      aria-label="Ưu đãi flash sale"
      className="min-w-0 space-y-4 rounded-xl border border-[#B83227]/30 bg-card p-5 text-card-foreground"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <LightningIcon weight="fill" aria-hidden="true" className="size-5 text-[#B83227] dark:text-[#EF6458]" />
          <span>Flash sale</span>
        </h2>
        <Badge variant="discount">-{discount}%</Badge>
      </div>
      <div className="flex flex-wrap items-baseline gap-3">
        <p className="text-2xl font-bold tabular-nums text-[#B83227] dark:text-[#EF6458]">{formatVnd(item.salePrice)}</p>
        <del className="text-sm tabular-nums text-muted-foreground">{formatVnd(item.originalPrice)}</del>
      </div>
      <FlashSaleCountdown {...clock} />
      <FlashSaleProgress item={item} />
      <p className="text-sm text-muted-foreground">Mỗi khách tối đa {item.perUserLimit}</p>
      {reason && <p role="status" id={`flash-sale-reason-${item.id}`} className="text-sm font-medium text-destructive">{reason}</p>}
      {disabled ? (
        <Button type="button" variant="flash" disabled aria-describedby={reason ? `flash-sale-reason-${item.id}` : undefined} className="h-11 w-full rounded-lg px-5 text-sm font-semibold">
          Mua ngay giá sốc
        </Button>
      ) : (
        <Button nativeButton={false} variant="flash" render={<Link href={href} />} className="h-11 w-full justify-between rounded-lg px-5 text-sm font-semibold">
          <span>Mua ngay giá sốc</span>
          <ArrowRightIcon weight="bold" aria-hidden="true" className="size-4" />
        </Button>
      )}
    </section>
  );
}
