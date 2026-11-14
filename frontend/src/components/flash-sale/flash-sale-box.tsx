"use client";

import Link from "next/link";
import { LightningIcon } from "@phosphor-icons/react";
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

  return (
    <section aria-label="Ưu đãi flash sale" className="min-w-0 space-y-4 rounded-2xl border border-border bg-card p-4 text-card-foreground sm:p-6">
      <h2 className="flex items-center gap-2 text-xl font-bold"><LightningIcon weight="fill" aria-hidden="true" className="size-5 text-destructive" />Flash sale</h2>
      <div className="flex flex-wrap items-baseline gap-3">
        <p className="text-2xl font-bold tabular-nums text-destructive">{formatVnd(item.salePrice)}</p>
        <del className="text-sm tabular-nums text-muted-foreground">{formatVnd(item.originalPrice)}</del>
      </div>
      <FlashSaleCountdown {...clock} />
      <FlashSaleProgress item={item} />
      <p className="text-sm text-muted-foreground">Mỗi khách tối đa {item.perUserLimit}</p>
      {reason && <p role="status" id={`flash-sale-reason-${item.id}`} className="text-sm font-medium text-destructive">{reason}</p>}
      {disabled ? (
        <Button type="button" disabled aria-describedby={reason ? `flash-sale-reason-${item.id}` : undefined} className="min-h-11 w-full rounded-full px-4 transition-none">Mua ngay giá sốc</Button>
      ) : (
        <Button nativeButton={false} render={<Link href={href} />} className="min-h-11 w-full rounded-full px-4 transition-none">Mua ngay giá sốc</Button>
      )}
    </section>
  );
}
