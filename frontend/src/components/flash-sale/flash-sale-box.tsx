"use client";

import Link from "next/link";
import { ArrowRightIcon, LightningIcon } from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconBadge } from "@/components/ui/icon-badge";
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
      className="min-w-0 rounded-[24px] bg-gradient-to-b from-red-500/12 to-red-500/[0.03] p-1.5 ring-1 ring-red-500/22"
    >
      <div className="space-y-4 rounded-[18px] bg-card p-4 text-card-foreground ring-1 ring-border/75 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <IconBadge tone="flash" size="sm">
              <LightningIcon weight="fill" />
            </IconBadge>
            <h2 className="text-lg font-bold tracking-tight">Flash sale</h2>
          </div>
          <Badge variant="flash" className="font-mono">-{discount}%</Badge>
        </div>
        <div className="flex flex-wrap items-baseline gap-3">
          <p className="font-mono text-2xl font-bold tabular-nums text-red-600 dark:text-red-400">{formatVnd(item.salePrice)}</p>
          <del className="font-mono text-sm tabular-nums text-muted-foreground">{formatVnd(item.originalPrice)}</del>
        </div>
        <FlashSaleCountdown {...clock} />
        <FlashSaleProgress item={item} />
        <p className="text-xs font-medium text-muted-foreground">Mỗi khách tối đa {item.perUserLimit}</p>
        {reason && <p role="status" id={`flash-sale-reason-${item.id}`} className="text-sm font-semibold text-destructive">{reason}</p>}
        {disabled ? (
          <Button type="button" variant="flash" disabled aria-describedby={reason ? `flash-sale-reason-${item.id}` : undefined} className="h-12 w-full rounded-full px-5 text-sm font-semibold">
            <LightningIcon weight="fill" aria-hidden="true" />
            Mua ngay giá sốc
          </Button>
        ) : (
          <Button nativeButton={false} variant="flash" render={<Link href={href} />} className="h-12 w-full justify-between rounded-full pr-2 pl-5 text-sm font-semibold">
            <span className="inline-flex items-center gap-2">
              <LightningIcon weight="fill" aria-hidden="true" />
              Mua ngay giá sốc
            </span>
            <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-white/20">
              <ArrowRightIcon weight="bold" className="size-4" />
            </span>
          </Button>
        )}
      </div>
    </section>
  );
}
