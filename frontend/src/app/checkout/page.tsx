"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { WarningCircleIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { CartEmptyState } from "@/components/cart/cart-drawer";
import { QuantityStepper } from "@/components/cart/quantity-stepper";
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

function Checkout({ userId, flashSaleItemId, quantity, onQuantityChange }: {
  userId: number;
  flashSaleItemId: number | null;
  quantity: number;
  onQuantityChange(quantity: number): void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [clientRequestId] = useState(() => crypto.randomUUID());
  const cartKey = ["cart", userId] as const;
  const flash = flashSaleItemId !== null;
  const summary = useQuery({
    queryKey: ["checkout", userId, flashSaleItemId, flash ? quantity : null],
    queryFn: async ({ signal }) => {
      const { data, error, response } = await api.GET("/api/checkout", {
        signal,
        params: { query: flash ? { flashSaleItemId, quantity } : {} },
      });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
    staleTime: 0,
    placeholderData: (previous) => previous,
  });
  const placeOrder = useMutation({
    mutationFn: async ({ input: { note, ...shippingAddress }, paymentMethod }: {
      input: CheckoutInput;
      paymentMethod: components["schemas"]["PlaceOrderRequest"]["paymentMethod"];
    }) => {
      if (!summary.data || summary.isFetching || summary.isPlaceholderData || summary.isError || summary.data.cart.hasIssues || !summary.data.cart.items.length) {
        throw new Error("Không thể đặt hàng. Vui lòng kiểm tra lại sản phẩm.");
      }
      const body: components["schemas"]["PlaceOrderRequest"] = {
        clientRequestId,
        paymentMethod,
        shippingAddress,
        note: note || null,
        expectedTotal: summary.data.total,
        flashSaleItemId,
        quantity: flash ? quantity : null,
      };
      const { data, error, response } = await api.POST("/api/orders", { body });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
    onSuccess: async (order) => {
      if (!flash) {
        await queryClient.cancelQueries({ queryKey: cartKey });
        queryClient.setQueryData<components["schemas"]["Cart"]>(cartKey, {
          items: [], subtotal: 0, totalQuantity: 0, hasIssues: false,
        });
        await queryClient.invalidateQueries({ queryKey: cartKey });
      }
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
        await summary.refetch();
        if (flash) await queryClient.invalidateQueries({ queryKey: ["flash-sales"] });
        else await queryClient.invalidateQueries({ queryKey: cartKey });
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
      {summary.isError && <p role="alert" className="text-sm text-destructive">{summary.error instanceof ApiError ? summary.error.message : "Không thể cập nhật thông tin thanh toán. Vui lòng thử lại."}</p>}
      {!empty && hasIssues && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-border bg-card p-6 text-card-foreground">
          <WarningCircleIcon aria-hidden="true" weight="regular" className="size-6 shrink-0 text-destructive" />
          <div className="min-w-0 space-y-2">
            <p>{flash ? summary.data.cart.items[0]?.maxQuantity === 0 ? "Sản phẩm đã hết suất hoặc bạn đã dùng hết hạn mức flash sale." : "Vui lòng giảm số lượng theo số suất và hạn mức còn lại." : "Một số sản phẩm không đủ hàng, vui lòng kiểm tra lại giỏ."}</p>
            {!flash && <Button nativeButton={false} render={<Link href="/cart" />} className="min-h-11 rounded-full px-6 transition-none">Xem lại giỏ hàng</Button>}
          </div>
        </div>
      )}
      <div hidden={empty} className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4 lg:sticky lg:top-28 lg:col-start-2 lg:row-start-1">
          <OrderSummary summary={summary.data} />
          {flash && <div className="space-y-3 rounded-2xl border border-border bg-card p-6 text-card-foreground">
            <p className="font-medium">Số lượng flash sale</p>
            <QuantityStepper quantity={quantity} maxQuantity={summary.data.cart.items[0]?.maxQuantity ?? 0} disabled={summary.isFetching || summary.isPlaceholderData || pending} onChange={onQuantityChange} />
            <p className="text-sm text-muted-foreground">Còn được mua tối đa {summary.data.cart.items[0]?.maxQuantity ?? 0} sản phẩm</p>
          </div>}
        </div>
        <div hidden={hasIssues} className="min-w-0 lg:col-start-1 lg:row-start-1">
          <AddressForm defaultAddress={summary.data.defaultAddress} disabled={empty || hasIssues || summary.isFetching || summary.isPlaceholderData || summary.isError || pending} pending={pending} onSubmit={(input, paymentMethod) => placeOrder.mutateAsync({ input, paymentMethod })} />
        </div>
      </div>
    </>
  );
}

function CheckoutContent() {
  const { user, status } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawId = searchParams.get("flashSaleItemId");
  const flashSaleItemId = rawId === null ? null : Number(rawId);
  const invalidFlash = flashSaleItemId !== null && (!Number.isSafeInteger(flashSaleItemId) || flashSaleItemId < 1);
  const rawQuantity = Number(searchParams.get("quantity") ?? 1);
  const quantity = Number.isSafeInteger(rawQuantity) && rawQuantity > 0 ? rawQuantity : 1;
  const query = searchParams.toString();
  const checkoutUrl = `/checkout${query ? `?${query}` : ""}`;

  useEffect(() => {
    if (status === "guest") router.replace(`/login?next=${encodeURIComponent(checkoutUrl)}`);
  }, [status, router, checkoutUrl]);

  return (
    invalidFlash ? <p role="alert" className="text-destructive">Liên kết flash sale không hợp lệ.</p> :
      status === "authenticated" && user ? <Checkout key={`${user.id}:${router.bfcacheId}:${flashSaleItemId}`} userId={user.id} flashSaleItemId={flashSaleItemId} quantity={quantity} onQuantityChange={(next) => {
        const params = new URLSearchParams(query);
        params.set("quantity", String(next));
        router.replace(`/checkout?${params.toString()}`, { scroll: false });
      }} /> : <CheckoutSkeleton />
  );
}

export default function CheckoutPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-12 md:px-8 lg:py-16">
      <h1 className="text-[32px] leading-tight font-semibold tracking-[-0.02em] md:text-[40px]">Thanh toán</h1>
      <Suspense fallback={<CheckoutSkeleton />}><CheckoutContent /></Suspense>
    </main>
  );
}
