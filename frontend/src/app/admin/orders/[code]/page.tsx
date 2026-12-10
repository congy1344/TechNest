"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { OrderTimeline } from "@/components/orders/order-timeline";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/auth/auth-provider";
import { formatVnd } from "@/lib/format";
import { adminOrderFilters, adminOrdersHref, adminPaymentLabels, adminTransitions, formatOrderDate } from "@/lib/orders/admin";
import { AdminAccess } from "../../admin-access";

const actionLabels = {
  SHIPPING: "Chuyển sang đang giao",
  DELIVERED: "Xác nhận đã giao",
  CANCELLED: "Hủy đơn",
};

function AdminOrderDetail({ userId, code }: { userId: number; code: string }) {
  const { page, status } = adminOrderFilters(useSearchParams());
  const queryClient = useQueryClient();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const submitting = useRef(false);
  const orderKey = ["admin-order", userId, code] as const;
  const listKey = ["admin-orders", userId] as const;
  const order = useQuery({
    queryKey: orderKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const { data, error, response } = await api.GET("/api/admin/orders/{code}", { params: { path: { code } }, signal });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
  });
  const update = useMutation({
    mutationFn: async (target: keyof typeof actionLabels) => {
      const { data, error, response } = await api.PATCH("/api/admin/orders/{code}/status", {
        params: { path: { code } }, body: { status: target },
      });
      if (!response.ok || !data) throw new ApiError(response.status, error);
    },
    onSuccess: async () => {
      setConfirmCancel(false);
      toast.success("Đã cập nhật trạng thái đơn hàng");
      await refreshOrders();
    },
    onError: async (error) => {
      setConfirmCancel(false);
      if (error instanceof ApiError && error.status === 409) {
        toast.error("Trạng thái đơn đã thay đổi. Vui lòng kiểm tra lại đơn hàng.");
        await refreshOrders();
      } else {
        toast.error(error instanceof ApiError ? error.message : "Không thể kết nối. Vui lòng thử lại.");
      }
    },
    onSettled: () => { submitting.current = false; },
  });

  async function refreshOrders() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: orderKey }),
      queryClient.invalidateQueries({ queryKey: listKey }),
    ]);
  }

  function transition(target: keyof typeof actionLabels) {
    if (submitting.current || order.isFetching) return;
    submitting.current = true;
    update.mutate(target);
  }

  const detail = order.isError ? undefined : order.data;
  const missing = order.error instanceof ApiError && order.error.status === 404;
  const busy = order.isFetching || update.isPending;

  return (
    <div className="space-y-6">
      <Link href={adminOrdersHref(page, status)} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent-foreground hover:underline">
        <ArrowLeftIcon aria-hidden="true" className="size-4" /> Danh sách đơn hàng
      </Link>
      {order.isPending && <p role="status" className="rounded-2xl border bg-card p-6">Đang tải chi tiết đơn hàng…</p>}
      {order.isError && (
        <div role="alert" className="space-y-3 rounded-2xl border bg-card p-6">
          <h1 className="text-2xl font-bold tracking-tight">{missing ? "Không tìm thấy đơn hàng" : "Không thể tải đơn hàng"}</h1>
          {!missing && (
            <>
              <p>{order.error instanceof ApiError ? order.error.message : "Vui lòng thử lại."}</p>
              <Button variant="outline" className="min-h-11" disabled={order.isFetching} onClick={() => void order.refetch()}>Thử lại</Button>
            </>
          )}
        </div>
      )}
      {detail && (
        <>
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <h1 className="text-[32px] leading-tight font-bold tracking-tight md:text-[40px]">Đơn hàng <span className="whitespace-nowrap">{detail.code}</span></h1>
              <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <OrderStatusBadge status={detail.status} />
                <time dateTime={detail.createdAt}>{formatOrderDate(detail.createdAt)}</time>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2" aria-busy={update.isPending}>
              {adminTransitions[detail.status].map((target) => target === "CANCELLED" ? (
                <AlertDialog key={target} open={confirmCancel} onOpenChange={(open) => { if (!submitting.current) setConfirmCancel(open); }}>
                  <AlertDialogTrigger render={<Button variant="outline" className="min-h-11 px-5" disabled={busy} />}>Hủy đơn</AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Hủy đơn {detail.code}?</AlertDialogTitle>
                      <AlertDialogDescription>Hàng sẽ được trả về kho. Thao tác này không thể hoàn tác.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel disabled={update.isPending} className="min-h-11">Giữ đơn hàng</AlertDialogCancel>
                      <AlertDialogAction variant="destructive" disabled={busy} className="min-h-11" onClick={() => transition(target)}>
                        {update.isPending ? "Đang cập nhật…" : "Xác nhận hủy"}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              ) : (
                <Button key={target} disabled={busy} className="min-h-11 px-5" onClick={() => transition(target)}>
                  {update.isPending ? "Đang cập nhật…" : actionLabels[target]}
                </Button>
              ))}
            </div>
          </header>

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="min-w-0 space-y-6">
              <section className="space-y-4 rounded-2xl border bg-card p-5 sm:p-6">
                <h2 className="text-xl font-bold tracking-tight">Sản phẩm</h2>
                <ul className="divide-y border-y">
                  {detail.items.map((item) => (
                    <li key={item.variantId} className="flex flex-wrap justify-between gap-x-4 gap-y-2 py-3">
                      <div className="min-w-0">
                        <p className="font-medium wrap-anywhere">{item.productName}</p>
                        <p className="text-sm text-muted-foreground wrap-anywhere">{item.variantName} · {item.sku}</p>
                      </div>
                      <div className="tabular-nums sm:text-right">
                        <p className="font-semibold">{formatVnd(item.lineTotal)}</p>
                        <p className="text-sm text-muted-foreground">{item.quantity} × {formatVnd(item.unitPrice)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                <dl className="space-y-2 text-sm tabular-nums">
                  <div className="flex justify-between gap-4"><dt>Tạm tính</dt><dd>{formatVnd(detail.subtotal)}</dd></div>
                  <div className="flex justify-between gap-4"><dt>Phí giao hàng</dt><dd>{formatVnd(detail.shippingFee)}</dd></div>
                  <div className="flex justify-between gap-4 border-t pt-3 text-base font-bold"><dt>Tổng tiền</dt><dd>{formatVnd(detail.total)}</dd></div>
                </dl>
              </section>
              <section className="space-y-4 rounded-2xl border bg-card p-5 sm:p-6">
                <h2 className="text-xl font-bold tracking-tight">Tiến trình đơn hàng</h2>
                <OrderTimeline order={detail} />
              </section>
            </div>
            <section className="space-y-4 rounded-2xl border bg-card p-5 sm:p-6">
              <h2 className="text-xl font-bold tracking-tight">Giao hàng và thanh toán</h2>
              <dl className="space-y-4 text-sm wrap-anywhere">
                <div>
                  <dt className="text-muted-foreground">Người nhận</dt>
                  <dd className="font-medium">{detail.shippingAddress.recipientName}</dd>
                  <dd><a className="inline-flex min-h-11 items-center text-accent-foreground hover:underline" href={`tel:${detail.shippingAddress.phone}`}>{detail.shippingAddress.phone}</a></dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Địa chỉ</dt>
                  <dd>{detail.shippingAddress.addressLine}, {detail.shippingAddress.ward}, {detail.shippingAddress.province}</dd>
                </div>
                {detail.note && <div><dt className="text-muted-foreground">Ghi chú</dt><dd className="whitespace-pre-wrap">{detail.note}</dd></div>}
                <div><dt className="text-muted-foreground">Phương thức thanh toán</dt><dd>{adminPaymentLabels[detail.paymentMethod]}</dd></div>
              </dl>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

export default function AdminOrderPage() {
  const { code } = useParams<{ code: string }>();
  return <AdminAccess>{(userId) => <AdminOrderDetail key={`${userId}:${code}`} userId={userId} code={code} />}</AdminAccess>;
}
