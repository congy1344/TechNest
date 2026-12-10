"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/auth/auth-provider";
import { formatVnd } from "@/lib/format";
import { adminOrderFilters, adminOrdersHref, adminPaymentLabels, adminStatuses, formatOrderDate } from "@/lib/orders/admin";
import { statusLabel } from "@/lib/orders/status";
import { AdminAccess } from "../admin-access";

function OrderList({ userId }: { userId: number }) {
  const router = useRouter();
  const { page, status } = adminOrderFilters(useSearchParams());
  const orders = useQuery({
    queryKey: ["admin-orders", userId, page, status],
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const { data, error, response } = await api.GET("/api/admin/orders", {
        params: { query: { page, status } }, signal,
      });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
  });
  const listHref = adminOrdersHref(page, status);
  const search = listHref.slice("/admin/orders".length);
  const result = orders.data;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[32px] leading-tight font-bold tracking-tight md:text-[40px]">Quản lý đơn hàng</h1>
        <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
          Trạng thái
          <select
            className="min-h-11 rounded-lg border border-input bg-card px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            value={status ?? ""}
            onChange={(event) => {
              const selected = adminStatuses.find((value) => value === event.target.value);
              router.push(adminOrdersHref(0, selected));
            }}
          >
            <option value="">Tất cả</option>
            {adminStatuses.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}
          </select>
        </label>
      </header>

      {orders.isPending && <p role="status" className="rounded-2xl border bg-card p-6">Đang tải đơn hàng…</p>}
      {orders.isError && (
        <div role="alert" className="space-y-3 rounded-2xl border bg-card p-6">
          <p>{orders.error instanceof ApiError ? orders.error.message : "Không thể tải đơn hàng."}</p>
          <Button variant="outline" className="min-h-11" disabled={orders.isFetching} onClick={() => void orders.refetch()}>Thử lại</Button>
        </div>
      )}
      {!orders.isError && result && (
        <>
          {result.items.length === 0 ? (
            <div className="space-y-3 rounded-2xl border bg-card p-6">
              <p>{page > 0 ? "Không có đơn hàng ở trang này." : "Không có đơn hàng phù hợp."}</p>
              {page > 0 && <Link href={adminOrdersHref(0, status)} className="inline-flex min-h-11 items-center text-accent-foreground hover:underline">Về trang đầu</Link>}
            </div>
          ) : (
            <div role="region" aria-label="Danh sách đơn hàng" tabIndex={0} className="overflow-x-auto rounded-2xl border bg-card focus-visible:outline-2 focus-visible:outline-ring">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead className="border-b bg-muted/60 text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium sm:px-6">Mã đơn</th>
                    <th scope="col" className="px-4 py-3 font-medium">Ngày đặt</th>
                    <th scope="col" className="px-4 py-3 font-medium">Trạng thái</th>
                    <th scope="col" className="px-4 py-3 font-medium">Thanh toán</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium sm:px-6">Tổng tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {result.items.map((order) => (
                    <tr key={order.code} className="hover:bg-muted/40">
                      <th scope="row" className="px-4 py-1 sm:px-6">
                        <Link href={`/admin/orders/${encodeURIComponent(order.code)}${search}`} className="inline-flex min-h-11 items-center font-semibold text-accent-foreground underline-offset-4 hover:underline">
                          {order.code}
                        </Link>
                      </th>
                      <td className="px-4 py-2"><time dateTime={order.createdAt} className="whitespace-nowrap">{formatOrderDate(order.createdAt)}</time></td>
                      <td className="px-4 py-2 whitespace-nowrap"><OrderStatusBadge status={order.status} /></td>
                      <td className="px-4 py-2">{adminPaymentLabels[order.paymentMethod]}</td>
                      <td className="px-4 py-2 text-right font-semibold whitespace-nowrap tabular-nums sm:px-6">{formatVnd(order.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {result.totalPages > 1 && page < result.totalPages && (
            <nav aria-label="Phân trang đơn hàng" className="flex flex-wrap items-center justify-end gap-3 text-sm">
              {page > 0 && <Button nativeButton={false} render={<Link href={adminOrdersHref(page - 1, status)} />} variant="outline" className="min-h-11">Trang trước</Button>}
              <span className="tabular-nums">Trang {page + 1} / {result.totalPages}</span>
              {page + 1 < result.totalPages && <Button nativeButton={false} render={<Link href={adminOrdersHref(page + 1, status)} />} variant="outline" className="min-h-11">Trang sau</Button>}
            </nav>
          )}
        </>
      )}
    </div>
  );
}

export default function AdminOrdersPage() {
  return <AdminAccess>{(userId) => <OrderList key={userId} userId={userId} />}</AdminAccess>;
}
