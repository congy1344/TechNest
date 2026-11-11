"use client";

import Image from "next/image";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import type { components } from "@/lib/api/schema";
import { formatVnd } from "@/lib/format";

export function OrderSummary({ summary }: { summary: components["schemas"]["CheckoutSummary"] }) {
  return (
    <aside aria-label="Tóm tắt đơn hàng" className="min-w-0 space-y-6 rounded-2xl border border-border bg-card p-6 text-card-foreground">
      <h2 className="text-xl font-bold tracking-tight">Tóm tắt đơn hàng</h2>
      <ul aria-label="Sản phẩm đặt mua" className="space-y-4">
        {summary.cart.items.map((item) => (
          <li key={item.variantId} className="flex gap-3">
            <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
              {item.thumbnailUrl && <Image src={item.thumbnailUrl} alt="" fill sizes="64px" className="object-cover" />}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-medium wrap-anywhere">{item.productName}</p>
              <p className="text-sm wrap-anywhere text-muted-foreground">{item.variantName}</p>
              <p className="text-sm font-bold tabular-nums">{item.quantity} × {formatVnd(item.price)}</p>
            </div>
          </li>
        ))}
      </ul>
      <Separator />
      <dl className="space-y-4" aria-live="polite" aria-atomic="true">
        <div className="flex flex-wrap justify-between gap-2"><dt className="text-muted-foreground">Tạm tính</dt><dd className="font-bold tabular-nums">{formatVnd(summary.cart.subtotal)}</dd></div>
        <div className="flex flex-wrap justify-between gap-2"><dt className="text-muted-foreground">Phí vận chuyển</dt><dd className="font-bold tabular-nums">{formatVnd(summary.shippingFee)}</dd></div>
        <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4 text-lg font-bold"><dt>Tổng cộng</dt><dd className="tabular-nums">{formatVnd(summary.total)}</dd></div>
      </dl>
    </aside>
  );
}

export function OrderSummarySkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6 rounded-2xl border border-border bg-card p-6">
      <Skeleton className="h-7 w-48 animate-none" />
      <div className="space-y-4">{[0, 1].map((item) => <div key={item} className="flex gap-3"><Skeleton className="size-16 shrink-0 animate-none rounded-lg" /><div className="flex-1 space-y-2"><Skeleton className="h-5 w-full animate-none" /><Skeleton className="h-4 w-2/3 animate-none" /><Skeleton className="h-5 w-28 animate-none" /></div></div>)}</div>
      <Separator />
      <div className="space-y-4">{[0, 1, 2].map((line) => <Skeleton key={line} className="h-6 w-full animate-none" />)}</div>
    </div>
  );
}
