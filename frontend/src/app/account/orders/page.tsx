"use client";

import { Suspense, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon, CaretLeftIcon, CaretRightIcon, PackageIcon } from "@phosphor-icons/react";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/client";
import { ApiError, useAuth } from "@/lib/auth/auth-provider";
import { formatVnd } from "@/lib/format";

const date = new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" });

function OrdersSkeleton() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Đang tải đơn hàng…</span>
      {[0, 1, 2].map((item) => (
        <div key={item} aria-hidden="true" className="flex gap-4 rounded-2xl border border-border bg-card p-4 sm:p-6">
          <Skeleton className="size-16 shrink-0 animate-none rounded-lg sm:size-20" />
          <div className="min-w-0 flex-1 space-y-3"><Skeleton className="h-6 w-40 max-w-full animate-none" /><Skeleton className="h-5 w-28 animate-none" /><Skeleton className="h-6 w-32 animate-none" /></div>
        </div>
      ))}
    </div>
  );
}

function OrderList({ userId, page }: { userId: number; page: number }) {
  const orders = useQuery({
    queryKey: ["orders", userId, page],
    queryFn: async ({ signal }) => {
      const { data, error, response } = await api.GET("/api/orders", { params: { query: { page } }, signal });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
    staleTime: 0,
  });

  if (!orders.data) {
    if (orders.isPending) return <OrdersSkeleton />;
    return (
      <div role="alert" className="space-y-4 rounded-2xl border border-border bg-card p-6">
        <p>{orders.error instanceof ApiError ? orders.error.message : "Không thể tải đơn hàng. Vui lòng thử lại."}</p>
        <Button disabled={orders.isFetching} onClick={() => void orders.refetch()} className="min-h-11 rounded-full px-6 transition-none">Thử lại</Button>
      </div>
    );
  }

  const { items, page: currentPage, totalPages } = orders.data;
  return (
    <>
      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-card px-4 py-12 text-center text-card-foreground">
          <PackageIcon aria-hidden="true" weight="duotone" className="size-12 text-muted-foreground" />
          <h2 className="text-xl font-bold">{page > 0 ? "Không có đơn hàng ở trang này" : "Bạn chưa có đơn hàng nào"}</h2>
          <p className="text-muted-foreground">Khám phá sản phẩm và chọn món đồ công nghệ bạn yêu thích.</p>
          <Button nativeButton={false} render={<Link href="/products" />} className="min-h-11 rounded-full px-6 transition-none">Tiếp tục mua sắm</Button>
          {page > 0 && <Button variant="outline" nativeButton={false} render={<Link href="/account/orders?page=0" />} className="min-h-11 rounded-full px-6 transition-none">Về trang đầu</Button>}
        </div>
      ) : (
        <ul aria-label="Danh sách đơn hàng" className="space-y-4">
          {items.map((order) => (
            <li key={order.code}>
              <Link href={`/account/orders/${encodeURIComponent(order.code)}`} className="flex min-h-11 gap-4 rounded-2xl border border-border bg-card p-4 text-card-foreground hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-6">
                <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted sm:size-20">
                  {order.thumbnailUrl && <Image src={order.thumbnailUrl} alt="" fill sizes="(min-width: 640px) 80px, 64px" className="object-cover" />}
                </div>
                <div className="min-w-0 flex-1 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold wrap-anywhere">{order.code}</h2><OrderStatusBadge status={order.status} /></div>
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground"><time dateTime={order.createdAt}>{date.format(new Date(order.createdAt))}</time><span>{order.itemCount} sản phẩm</span></p>
                  <p className="font-bold tabular-nums wrap-anywhere">{formatVnd(order.total)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {(currentPage > 0 || totalPages > 1) && (
        <nav aria-label="Phân trang đơn hàng" className="flex flex-wrap items-center justify-center gap-3 pt-4">
          {currentPage > 0 && <Button variant="outline" nativeButton={false} render={<Link href={`/account/orders?page=${currentPage - 1}`} />} className="min-h-11 rounded-full px-4 transition-none"><CaretLeftIcon aria-hidden="true" className="size-5" />Trang trước</Button>}
          {totalPages > 0 && currentPage < totalPages && <span aria-current="page" className="text-sm tabular-nums text-muted-foreground">Trang {currentPage + 1} / {totalPages}</span>}
          {currentPage < totalPages - 1 && <Button variant="outline" nativeButton={false} render={<Link href={`/account/orders?page=${currentPage + 1}`} />} className="min-h-11 rounded-full px-4 transition-none">Trang sau<CaretRightIcon aria-hidden="true" className="size-5" /></Button>}
        </nav>
      )}
    </>
  );
}

function OrdersContent() {
  const { user, status } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const value = Number(searchParams.get("page") ?? "0");
  const page = Number.isInteger(value) && value >= 0 && value <= 2_147_483_647 ? value : 0;
  const query = searchParams.toString();
  const next = `/account/orders${query ? `?${query}` : ""}`;

  useEffect(() => {
    if (status === "guest") router.replace(`/login?next=${encodeURIComponent(next)}`);
  }, [status, router, next]);

  return status === "authenticated" && user ? <OrderList key={user.id} userId={user.id} page={page} /> : <OrdersSkeleton />;
}

export default function OrdersPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-12 md:px-8 lg:py-16">
      <div className="space-y-4">
        <Button variant="ghost" nativeButton={false} render={<Link href="/account" />} className="min-h-11 rounded-full px-4 transition-none"><ArrowLeftIcon aria-hidden="true" className="size-5" />Tài khoản</Button>
        <h1 className="text-[32px] leading-tight font-bold tracking-tight md:text-[40px]">Đơn hàng của tôi</h1>
      </div>
      <Suspense fallback={<OrdersSkeleton />}><OrdersContent /></Suspense>
    </main>
  );
}
