"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/auth/auth-provider";
import { formatRemaining } from "@/lib/orders/countdown";

const expiredMessage = "Đã hết thời gian thanh toán, đơn sẽ tự hủy";

export function PayNow({ code, paymentExpiresAt, onRefresh }: {
  code: string;
  paymentExpiresAt: string | null;
  onRefresh(): Promise<unknown>;
}) {
  const [remaining, setRemaining] = useState<number | null>(null);
  const submitting = useRef(false);

  useEffect(() => {
    const update = () => {
      const ms = Date.parse(paymentExpiresAt ?? "") - Date.now();
      setRemaining(Number.isFinite(ms) ? Math.max(0, ms) : 0);
    };
    const initial = setTimeout(update, 0);
    const interval = setInterval(update, 1000);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [paymentExpiresAt]);

  const payment = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.POST("/api/orders/{code}/payment", { params: { path: { code } } });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
    onSuccess: (data) => { window.location.assign(data.paymentUrl); },
    onError: async (error) => {
      toast.error(error instanceof ApiError ? error.message : "Không thể kết nối. Vui lòng thử lại.");
      if (error instanceof ApiError && (error.status === 409 || error.status === 503)) {
        await onRefresh();
      }
    },
    onSettled: () => { submitting.current = false; },
  });
  const expired = remaining === 0;
  const pending = payment.isPending || payment.isSuccess;

  return (
    <section aria-labelledby="pay-now-title" className="space-y-4 rounded-2xl border border-border bg-card p-6 text-card-foreground">
      <h2 id="pay-now-title" className="text-xl font-bold tracking-tight">Thanh toán qua VNPay</h2>
      <p aria-hidden="true" className="text-sm text-muted-foreground">
        {remaining === null ? "Đang tính thời gian thanh toán…" : expired ? expiredMessage : <>Thời gian thanh toán còn lại: <span className="font-bold tabular-nums text-foreground">{formatRemaining(remaining)}</span></>}
      </p>
      <p aria-live="polite" aria-atomic="true" className="sr-only">
        {remaining === null ? "" : expired ? expiredMessage : `Còn ${Math.ceil(remaining / 60_000)} phút để thanh toán`}
      </p>
      <Button type="button" disabled={remaining === null || expired || pending} aria-busy={payment.isPending} className="min-h-11 w-full rounded-full px-6 transition-none sm:w-auto" onClick={() => {
        if (submitting.current) return;
        if (!paymentExpiresAt || Date.parse(paymentExpiresAt) <= Date.now()) {
          setRemaining(0);
          return;
        }
        submitting.current = true;
        payment.mutate();
      }}>{pending ? "Đang chuyển đến VNPay…" : "Thanh toán ngay"}</Button>
    </section>
  );
}
