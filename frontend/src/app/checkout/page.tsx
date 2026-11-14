"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { WarningCircleIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { CartEmptyState } from "@/components/cart/cart-drawer";
import { AddressForm, AddressFormSkeleton } from "@/components/checkout/address-form";
import { OrderSummary, OrderSummarySkeleton } from "@/components/checkout/order-summary";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { ApiError, useAuth } from "@/lib/auth/auth-provider";
import type { CheckoutInput } from "@/lib/checkout/schema";

function CheckoutSkeleton() {
  return (
    <div role="status" className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
      <span className="sr-only">Đang tải thông tin thanh toán…</span>
      <div className="min-w-0 lg:col-start-2 lg:row-start-1"><OrderSummarySkeleton /></div>
      <div className="min-w-0 lg:col-start-1 lg:row-start-1"><AddressFormSkeleton /></div>
    </div>
  );
}

function Checkout({ userId }: { userId: number }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [clientRequestId] = useState(() => crypto.randomUUID());
  const cartKey = ["cart", userId] as const;
  const summary = useQuery({
    queryKey: ["checkout", userId],
    queryFn: async ({ signal }) => {
      const { data, error, response } = await api.GET("/api/checkout", { signal });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
    staleTime: 0,
  });
  const placeOrder = useMutation({
    mutationFn: async ({ input: { note, ...shippingAddress }, paymentMethod }: {
      input: CheckoutInput;
      paymentMethod: components["schemas"]["PlaceOrderRequest"]["paymentMethod"];
    }) => {
      if (!summary.data || summary.isFetching || summary.data.cart.hasIssues || !summary.data.cart.items.length) {
        throw new Error("Không thể đặt hàng. Vui lòng kiểm tra lại giỏ hàng.");
      }
      const body: components["schemas"]["PlaceOrderRequest"] = {
        clientRequestId,
        paymentMethod,
        shippingAddress,
        note: note || null,
        expectedTotal: summary.data.total,
      };
      const { data, error, response } = await api.POST("/api/orders", { body });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
    onSuccess: async (order) => {
      await queryClient.cancelQueries({ queryKey: cartKey });
      queryClient.setQueryData<components["schemas"]["Cart"]>(cartKey, {
        items: [], subtotal: 0, totalQuantity: 0, hasIssues: false,
      });
      await queryClient.invalidateQueries({ queryKey: cartKey });
      if (order.paymentMethod === "VNPAY") {
        try {
          const { data, error, response } = await api.POST("/api/orders/{code}/payment", { params: { path: { code: order.code } } });
          if (!response.ok || !data) throw new ApiError(response.status, error);
          window.location.assign(data.paymentUrl);
        } catch {
          toast.error("Không tạo được link thanh toán, bạn có thể thử lại trong đơn hàng");
          router.replace(`/account/orders/${encodeURIComponent(order.code)}`);
        }
        return;
      }
      router.replace(`/account/orders/${encodeURIComponent(order.code)}?placed=1`);
    },
    onError: async (error) => {
      toast.error(error instanceof ApiError ? error.message : "Không thể kết nối. Vui lòng thử lại.");
      if (error instanceof ApiError && error.status === 409) {
        await Promise.all([
          summary.refetch(),
          queryClient.invalidateQueries({ queryKey: cartKey }),
        ]);
      }
    },
  });

  if (!summary.data) {
    if (summary.isPending) return <CheckoutSkeleton />;
    return (
      <div role="alert" className="space-y-4 rounded-2xl border border-border bg-card p-6 text-card-foreground">
        <p>{summary.error instanceof ApiError ? summary.error.message : "Không thể tải thông tin thanh toán. Vui lòng thử lại."}</p>
        <Button type="button" disabled={summary.isFetching} onClick={() => void summary.refetch()} className="min-h-11 rounded-full px-6 transition-none">Thử lại</Button>
      </div>
    );
  }

  const empty = summary.data.cart.items.length === 0;
  const hasIssues = summary.data.cart.hasIssues;
  const pending = placeOrder.isPending || placeOrder.isSuccess;

  return (
    <>
      {empty && <CartEmptyState />}
      {!empty && hasIssues && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-border bg-card p-6 text-card-foreground">
          <WarningCircleIcon aria-hidden="true" weight="regular" className="size-6 shrink-0 text-destructive" />
          <div className="min-w-0 space-y-2">
            <p>Một số sản phẩm không đủ hàng, vui lòng kiểm tra lại giỏ.</p>
            <Button nativeButton={false} render={<Link href="/cart" />} className="min-h-11 rounded-full px-6 transition-none">Xem lại giỏ hàng</Button>
          </div>
        </div>
      )}
      <div hidden={empty} className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 lg:sticky lg:top-28 lg:col-start-2 lg:row-start-1"><OrderSummary summary={summary.data} /></div>
        <div hidden={hasIssues} className="min-w-0 lg:col-start-1 lg:row-start-1">
          <AddressForm defaultAddress={summary.data.defaultAddress} disabled={empty || hasIssues || summary.isFetching || pending} pending={pending} onSubmit={(input, paymentMethod) => placeOrder.mutateAsync({ input, paymentMethod })} />
        </div>
      </div>
    </>
  );
}

export default function CheckoutPage() {
  const { user, status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "guest") router.replace("/login?next=/checkout");
  }, [status, router]);

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-12 md:px-8 lg:py-16">
      <h1 className="text-[32px] leading-tight font-bold tracking-tight md:text-[40px]">Thanh toán</h1>
      {status === "authenticated" && user ? <Checkout key={`${user.id}:${router.bfcacheId}`} userId={user.id} /> : <CheckoutSkeleton />}
    </main>
  );
}
