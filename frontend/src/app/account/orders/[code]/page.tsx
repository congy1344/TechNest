"use client";

import { Suspense, useEffect, useId, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon, CheckIcon, PackageIcon } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { CancelOrderButton } from "@/components/orders/cancel-order-button";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { PayNow } from "@/components/orders/pay-now";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/client";
import { ApiError, useAuth } from "@/lib/auth/auth-provider";
import { formatVnd } from "@/lib/format";
import { durations, easeOutSoft } from "@/lib/motion";

function OrderSkeleton() {
  return (
    <div role="status" className="space-y-8">
      <span className="sr-only">Đang tải chi tiết đơn hàng…</span>
      <div aria-hidden="true" className="space-y-3"><Skeleton className="h-10 w-64 max-w-full animate-none" /><Skeleton className="h-7 w-32 animate-none" /></div>
      <div aria-hidden="true" className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-8">
          <div className="space-y-6 rounded-2xl border border-border bg-card p-6"><Skeleton className="h-7 w-48 max-w-full animate-none" />{[0, 1, 2].map((step) => <div key={step} className="flex gap-3"><Skeleton className="size-10 shrink-0 animate-none rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-5 w-28 animate-none" /><Skeleton className="h-5 w-40 max-w-full animate-none" /></div></div>)}</div>
          <div className="space-y-4 rounded-2xl border border-border bg-card p-6"><Skeleton className="h-7 w-40 animate-none" />{[0, 1].map((item) => <div key={item} className="flex gap-3"><Skeleton className="size-16 shrink-0 animate-none rounded-lg" /><div className="flex-1 space-y-2"><Skeleton className="h-6 w-full animate-none" /><Skeleton className="h-5 w-28 animate-none" /><Skeleton className="h-5 w-32 animate-none" /></div></div>)}</div>
        </div>
        <div className="min-w-0 space-y-8">{[0, 1].map((section) => <div key={section} className="space-y-4 rounded-2xl border border-border bg-card p-6"><Skeleton className="h-7 w-40 animate-none" />{[0, 1, 2, 3].map((line) => <Skeleton key={line} className="h-6 w-full animate-none" />)}</div>)}</div>
      </div>
    </div>
  );
}

function OrderSuccess() {
  const reducedMotion = useReducedMotion();
  const maskId = useId();

  return (
    <div role="status" className="flex items-start gap-4 rounded-2xl border border-success/30 bg-success/10 p-6">
      {reducedMotion ? <CheckIcon aria-hidden="true" className="size-12 shrink-0 text-success" /> : (
        <svg aria-hidden="true" viewBox="0 0 256 256" className="size-12 shrink-0 text-success">
          <defs>
            <mask id={maskId} style={{ maskType: "alpha" }}>
              <motion.path d="M40 144 96 200 224 72" fill="none" stroke="currentColor" strokeWidth="32" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: durations.slow, ease: easeOutSoft }} />
            </mask>
          </defs>
          <CheckIcon width="256" height="256" mask={`url(#${maskId})`} />
        </svg>
      )}
      <div className="min-w-0 space-y-1"><h2 className="text-xl font-bold tracking-tight">Đặt hàng thành công</h2><p className="text-sm text-muted-foreground">Cảm ơn bạn đã mua sắm tại TechNest. Bạn có thể theo dõi đơn hàng ngay bên dưới.</p></div>
    </div>
  );
}

function OrderDetail({ userId, code, placed }: { userId: number; code: string; placed: boolean }) {
  const router = useRouter();
  const [showSuccess] = useState(placed);
  const order = useQuery({
    queryKey: ["order", userId, code],
    queryFn: async ({ signal }) => {
      const { data, error, response } = await api.GET("/api/orders/{code}", { params: { path: { code } }, signal });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
    staleTime: 0,
    retry: (failureCount, error) => !(error instanceof ApiError && error.status === 404) && failureCount < 2,
  });

  useEffect(() => {
    if (placed && order.data) router.replace(`/account/orders/${encodeURIComponent(code)}`, { scroll: false });
  }, [placed, order.data, router, code]);

  if (order.error instanceof ApiError && order.error.status === 404) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-card px-4 py-12 text-center">
        <PackageIcon aria-hidden="true" weight="duotone" className="size-12 text-muted-foreground" />
        <h1 className="text-2xl font-bold tracking-tight">Không tìm thấy đơn hàng</h1>
        <Button nativeButton={false} render={<Link href="/account/orders" />} className="min-h-11 rounded-full px-6 transition-none">Về đơn hàng của tôi</Button>
      </div>
    );
  }

  if (!order.data) {
    if (order.isPending) return <OrderSkeleton />;
    return (
      <div role="alert" className="space-y-4 rounded-2xl border border-border bg-card p-6">
        <h1 className="text-2xl font-bold tracking-tight">Không thể tải đơn hàng</h1>
        <p>{order.error instanceof ApiError ? order.error.message : "Không thể kết nối. Vui lòng thử lại."}</p>
        <Button disabled={order.isFetching} onClick={() => void order.refetch()} className="min-h-11 rounded-full px-6 transition-none">Thử lại</Button>
      </div>
    );
  }

  const detail = order.data;
  const address = detail.shippingAddress;

  return (
    <div className="space-y-8">
      {showSuccess && detail.status !== "CANCELLED" && <OrderSuccess />}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 space-y-3"><h1 className="text-[28px] leading-tight font-bold tracking-tight sm:text-[32px] md:text-[40px]">Đơn hàng <span className="whitespace-nowrap">{detail.code}</span></h1><OrderStatusBadge status={detail.status} /></div>
        {detail.cancellable && <CancelOrderButton code={detail.code} userId={userId} />}
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-8">
          {detail.status === "PENDING_PAYMENT" && <PayNow key={`${detail.code}:${detail.paymentExpiresAt}`} code={detail.code} paymentExpiresAt={detail.paymentExpiresAt} onRefresh={() => order.refetch()} />}
          <section aria-labelledby="timeline-title" className="space-y-6 rounded-2xl border border-border bg-card p-6 text-card-foreground">
            <h2 id="timeline-title" className="text-xl font-bold tracking-tight">Tiến trình đơn hàng</h2>
            <OrderTimeline order={detail} />
          </section>
          <section aria-labelledby="items-title" className="space-y-6 rounded-2xl border border-border bg-card p-6 text-card-foreground">
            <h2 id="items-title" className="text-xl font-bold tracking-tight">Sản phẩm đã đặt</h2>
            <ul className="divide-y divide-border">
              {detail.items.map((item) => (
                <li key={item.variantId}>
                  <Link href={`/products/${encodeURIComponent(item.productSlug)}`} className="flex min-h-11 gap-3 rounded-lg py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                    <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">{item.thumbnailUrl && <Image src={item.thumbnailUrl} alt="" fill sizes="64px" className="object-cover" />}</div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-medium wrap-anywhere">{item.productName}</p>
                      <p className="text-sm wrap-anywhere text-muted-foreground">{item.variantName}</p>
                      <p className="text-xs wrap-anywhere text-muted-foreground">SKU: {item.sku}</p>
                      <div className="flex flex-wrap justify-between gap-2 text-sm tabular-nums"><p>{item.quantity} × {formatVnd(item.unitPrice)}</p><p className="font-bold">{formatVnd(item.lineTotal)}</p></div>
                    </div>
                  </Link>
                  {detail.status === "DELIVERED" && (
                    <Link href={`/products/${encodeURIComponent(item.productSlug)}#product-reviews`} className="mb-2 inline-flex min-h-11 items-center rounded-sm text-sm font-medium text-accent-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                      Đánh giá sản phẩm<span className="sr-only"> {item.productName}</span>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>
        <div className="min-w-0 space-y-8">
          <section aria-labelledby="address-title" className="space-y-4 rounded-2xl border border-border bg-card p-6 text-card-foreground">
            <h2 id="address-title" className="text-xl font-bold tracking-tight">Địa chỉ nhận hàng</h2>
            <address className="space-y-2 leading-relaxed wrap-anywhere not-italic"><p className="font-medium">{address.recipientName}</p><p>{address.phone}</p><p>{address.addressLine}, {address.ward}, {address.province}</p></address>
            {detail.note && <div className="space-y-2 border-t border-border pt-4"><h3 className="font-medium">Ghi chú</h3><p className="text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere text-muted-foreground">{detail.note}</p></div>}
          </section>
          <section aria-labelledby="total-title" className="space-y-6 rounded-2xl border border-border bg-card p-6 text-card-foreground">
            <h2 id="total-title" className="text-xl font-bold tracking-tight">Thanh toán</h2>
            <p className="text-sm text-muted-foreground">{detail.paymentMethod === "COD" ? "Thanh toán khi nhận hàng (COD)" : "Thanh toán qua VNPay"}</p>
            <dl className="space-y-4">
              <div className="flex flex-wrap justify-between gap-2"><dt className="text-muted-foreground">Tạm tính</dt><dd className="font-bold tabular-nums">{formatVnd(detail.subtotal)}</dd></div>
              <div className="flex flex-wrap justify-between gap-2"><dt className="text-muted-foreground">Phí vận chuyển</dt><dd className="font-bold tabular-nums">{formatVnd(detail.shippingFee)}</dd></div>
              <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4 text-lg font-bold"><dt>Tổng cộng</dt><dd className="tabular-nums">{formatVnd(detail.total)}</dd></div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}

function OrderContent() {
  const { user, status } = useAuth();
  const router = useRouter();
  const { code } = useParams<{ code: string }>();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const next = `/account/orders/${encodeURIComponent(code)}${query ? `?${query}` : ""}`;

  useEffect(() => {
    if (status === "guest") router.replace(`/login?next=${encodeURIComponent(next)}`);
  }, [status, router, next]);

  return status === "authenticated" && user ? <OrderDetail key={`${user.id}:${code}:${router.bfcacheId}`} userId={user.id} code={code} placed={searchParams.get("placed") === "1"} /> : <OrderSkeleton />;
}

export default function OrderPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-12 md:px-8 lg:py-16">
      <Button variant="ghost" nativeButton={false} render={<Link href="/account/orders" />} className="min-h-11 rounded-full px-4 transition-none"><ArrowLeftIcon aria-hidden="true" className="size-5" />Đơn hàng của tôi</Button>
      <Suspense fallback={<OrderSkeleton />}><OrderContent /></Suspense>
    </main>
  );
}
