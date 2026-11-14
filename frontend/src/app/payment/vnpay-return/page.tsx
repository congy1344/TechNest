"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { ApiError } from "@/lib/auth/auth-provider";

type PaymentResult = components["schemas"]["PaymentResult"];

function Confirming() {
  return <p role="status" className="text-muted-foreground">Đang xác nhận thanh toán…</p>;
}

function VnpayReturn() {
  const router = useRouter();
  const request = useRef<Promise<PaymentResult> | null>(null);
  const [result, setResult] = useState<PaymentResult | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    // Reuse the request when StrictMode replays this effect.
    request.current ??= (async () => {
      const response = await fetch("/api/payments/vnpay/return" + window.location.search);
      if (!response.ok) throw new Error("Không xác nhận được giao dịch");
      return await response.json() as PaymentResult;
    })();
    void request.current.then((data) => {
      if (!active) return;
      if (data.paid) {
        router.replace(`/account/orders/${encodeURIComponent(data.orderCode)}?placed=1`);
      } else {
        setResult(data);
      }
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [router]);

  const retry = useMutation({
    mutationFn: async () => {
      if (!result) throw new Error("Không xác nhận được giao dịch");
      const { data, error, response } = await api.POST("/api/orders/{code}/payment", { params: { path: { code: result.orderCode } } });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
    onSuccess: (data) => { window.location.assign(data.paymentUrl); },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Không thể kết nối. Vui lòng thử lại.");
    },
  });

  if (failed) {
    return (
      <div className="space-y-6">
        <p role="alert">Không xác nhận được giao dịch</p>
        <Button nativeButton={false} render={<Link href="/account/orders" />} className="min-h-11 rounded-full px-6 transition-none">Về đơn hàng của tôi</Button>
      </div>
    );
  }

  if (!result) return <Confirming />;

  const pending = retry.isPending || retry.isSuccess;
  return (
    <div className="space-y-6">
      <p role="status">{result.message}</p>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Button type="button" disabled={pending} aria-busy={retry.isPending} onClick={() => retry.mutate()} className="min-h-11 rounded-full px-6 transition-none">{pending ? "Đang chuyển đến VNPay…" : "Thử thanh toán lại"}</Button>
        <Button variant="outline" nativeButton={false} render={<Link href={`/account/orders/${encodeURIComponent(result.orderCode)}`} />} className="min-h-11 rounded-full px-6 transition-none">Xem đơn hàng</Button>
      </div>
    </div>
  );
}

function ReturnContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  return <VnpayReturn key={`${searchParams.toString()}:${router.bfcacheId}`} />;
}

export default function VnpayReturnPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-8 px-4 py-12 md:px-8 lg:py-16">
      <h1 className="text-[32px] leading-tight font-bold tracking-tight md:text-[40px]">Kết quả thanh toán</h1>
      <section className="rounded-2xl border border-border bg-card p-6 text-card-foreground sm:p-8">
        <Suspense fallback={<Confirming />}><ReturnContent /></Suspense>
      </section>
    </main>
  );
}
