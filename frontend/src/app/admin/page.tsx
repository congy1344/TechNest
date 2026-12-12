"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { RevenueChart } from "@/components/admin/revenue-chart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { ApiError } from "@/lib/auth/auth-provider";
import { dashboardPeriodError } from "@/lib/dashboard/filters";
import { formatVnd } from "@/lib/format";
import { AdminAccess } from "./admin-access";

type Dashboard = components["schemas"]["Dashboard"];
const countFormat = new Intl.NumberFormat("vi-VN");

function PeriodFilter({ from, to, groupBy }: Pick<Dashboard, "from" | "to" | "groupBy">) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const first = String(values.get("from") ?? "");
    const last = String(values.get("to") ?? "");
    const unit = String(values.get("groupBy") ?? "day");
    const invalid = dashboardPeriodError(first, last);
    setError(invalid);
    if (invalid) return;
    router.push(`/admin?${new URLSearchParams({ from: first, to: last, groupBy: unit })}`);
  }

  return (
    <form aria-label="Lọc kỳ báo cáo" onSubmit={submit} className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 font-mono text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Từ ngày<Input name="from" type="date" required defaultValue={from} className="mt-1 block h-9 w-auto min-w-36 rounded-[4px] font-mono text-xs text-foreground" /></label>
        <label className="space-y-1 font-mono text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Đến ngày<Input name="to" type="date" required defaultValue={to} className="mt-1 block h-9 w-auto min-w-36 rounded-[4px] font-mono text-xs text-foreground" /></label>
        <label className="space-y-1 font-mono text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
          Nhóm theo
          <select name="groupBy" defaultValue={groupBy} className="mt-1 block h-9 cursor-pointer rounded-[4px] border border-input bg-background px-3 font-sans text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            <option value="day">Ngày</option><option value="month">Tháng</option>
          </select>
        </label>
        <Button type="submit" className="h-9 rounded-[4px] px-4 text-xs font-semibold tracking-wider uppercase">Áp dụng</Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  );
}

function DashboardContent({ userId }: { userId: number }) {
  const params = useSearchParams();
  const from = params.get("from") ?? undefined;
  const to = params.get("to") ?? undefined;
  const groupBy = params.get("groupBy") ?? undefined;
  const dashboard = useQuery({
    queryKey: ["admin-dashboard", userId, from, to, groupBy],
    retry: false,
    queryFn: async ({ signal }) => {
      const { response, error, data } = await api.GET("/api/admin/dashboard", { params: { query: { from, to, groupBy } }, signal });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
  });
  const data = dashboard.data;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div className="space-y-1.5">
          <h1 className="text-[32px] font-bold tracking-tight md:text-[40px]">Tổng quan vận hành</h1>
          <p className="text-sm text-muted-foreground">Kỳ báo cáo theo giờ Việt Nam</p>
        </div>
        {data && <PeriodFilter key={`${data.from}:${data.to}:${data.groupBy}`} from={data.from} to={data.to} groupBy={data.groupBy} />}
      </header>
      {dashboard.isPending && <p role="status" className="rounded-2xl border bg-card p-6">Đang tải số liệu…</p>}
      {dashboard.isError && (
        <div role="alert" className="space-y-3 rounded-2xl border bg-card p-6">
          <p>{dashboard.error instanceof ApiError ? dashboard.error.message : "Không thể tải số liệu."}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" className="min-h-11" onClick={() => void dashboard.refetch()}>Thử lại</Button>
            {params.size > 0 && <Link href="/admin" className="inline-flex min-h-11 items-center text-sm text-accent-foreground hover:underline">Về kỳ mặc định</Link>}
          </div>
        </div>
      )}
      {!dashboard.isError && data && (
        <>
          <dl className="grid divide-y divide-border overflow-hidden rounded-[4px] border border-border bg-card sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="space-y-2 p-6">
              <div className="flex items-center justify-between">
                <dt className="font-mono text-xs font-semibold tracking-wider text-muted-foreground uppercase">Doanh thu giao thành công</dt>
                <span className="font-mono text-xs font-bold text-[#E63900]">01</span>
              </div>
              <dd className="font-mono text-3xl font-bold tracking-tight wrap-anywhere tabular-nums">{formatVnd(BigInt(data.revenue))}</dd>
              <dd className="text-xs text-muted-foreground">Theo ngày giao, gồm phí giao hàng</dd>
            </div>
            <div className="space-y-2 p-6">
              <div className="flex items-center justify-between">
                <dt className="font-mono text-xs font-semibold tracking-wider text-muted-foreground uppercase">Đơn phát sinh</dt>
                <span className="font-mono text-xs font-bold text-[#E63900]">02</span>
              </div>
              <dd className="font-mono text-3xl font-bold tracking-tight tabular-nums">{countFormat.format(data.ordersPlaced)}</dd>
              <dd className="text-xs text-muted-foreground">Theo ngày đặt, mọi trạng thái</dd>
            </div>
          </dl>
          <RevenueChart key={`${data.from}:${data.to}:${data.groupBy}`} series={data.series} monthly={data.groupBy === "month"} />
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <section aria-labelledby="top-variants-title" className="min-w-0 space-y-4 rounded-[4px] border border-border bg-card p-6">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h2 id="top-variants-title" className="text-lg font-bold tracking-tight">Top 5 biến thể bán chạy</h2>
                <span className="font-mono text-xs text-muted-foreground">03</span>
              </div>
              {!data.topVariants.length ? <p className="text-sm text-muted-foreground">Chưa có biến thể được giao trong kỳ.</p> : (
                <ol className="divide-y divide-border">
                  {data.topVariants.map((variant, index) => (
                    <li key={variant.sku} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden="true"
                          className={`flex size-7 shrink-0 items-center justify-center rounded-[3px] font-mono text-xs font-bold tabular-nums ${
                            index === 0 ? "bg-foreground text-background" : "border border-border bg-secondary text-muted-foreground"
                          }`}
                        >
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="min-w-0">
                          <strong className="block text-sm font-semibold wrap-anywhere">{variant.productName}</strong>
                          <span className="block font-mono text-xs text-muted-foreground wrap-anywhere">{variant.variantName} · {variant.sku}</span>
                        </span>
                      </div>
                      <Badge variant="secondary" className="shrink-0 tabular-nums">{countFormat.format(variant.quantity)} đã giao</Badge>
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <section aria-labelledby="low-stock-title" className="min-w-0 space-y-4 rounded-[4px] border border-border bg-card p-6">
              <div className="flex items-start justify-between border-b border-border pb-3">
                <div>
                  <h2 id="low-stock-title" className="text-lg font-bold tracking-tight">Biến thể tồn thấp</h2>
                  <p className="text-xs text-muted-foreground">Tồn hiện tại từ 5 đơn vị trở xuống</p>
                </div>
                <span className="font-mono text-xs text-muted-foreground">04</span>
              </div>
              {!data.lowStock.length ? <p className="text-sm text-muted-foreground">Chưa có biến thể cần bổ sung tồn.</p> : (
                <ul className="divide-y divide-border">
                  {data.lowStock.map((variant) => (
                    <li key={variant.variantId} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      <Link href={`/admin/products/${variant.productId}`} className="flex min-h-10 min-w-0 flex-col justify-center gap-0.5 text-sm font-semibold wrap-anywhere hover:text-[#E63900] hover:underline">
                        {variant.productName}<span className="font-mono text-xs font-normal text-muted-foreground">{variant.variantName} · {variant.sku}</span>
                      </Link>
                      <Badge variant={variant.stock === 0 ? "destructive" : "warning"} className="shrink-0 gap-1.5 tabular-nums">
                        <span aria-hidden="true" className={`size-1.5 rounded-[1px] ${variant.stock === 0 ? "bg-red-500" : "bg-amber-500"}`} />
                        {variant.stock ? `Còn ${variant.stock}` : "Hết hàng"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

export default function AdminPage() {
  return <AdminAccess>{(userId) => <DashboardContent key={userId} userId={userId} />}</AdminAccess>;
}
