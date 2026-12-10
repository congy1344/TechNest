"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CampaignStatus } from "@/components/admin/flash-sale/campaign-status";
import { Button, buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/auth/auth-provider";
import { adminCampaignFilters, adminCampaignHref, campaignStatusLabels, campaignStatuses, formatCampaignTime } from "@/lib/flash-sale/admin";
import { AdminAccess } from "../admin-access";

function CampaignList({ userId }: { userId: number }) {
  const router = useRouter();
  const { page, status } = adminCampaignFilters(useSearchParams());
  const campaigns = useQuery({
    queryKey: ["admin-flash-sales", userId, page, status],
    retry: false,
    queryFn: async ({ signal }) => {
      const { data, error, response } = await api.GET("/api/admin/flash-sales", { params: { query: { page, status } }, signal });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
  });
  const result = campaigns.data;
  const search = adminCampaignHref(page, status).split("?")[1];
  const pageLinkClass = buttonVariants({ variant: "outline", className: "min-h-11" });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[32px] font-bold tracking-tight md:text-[40px]">Quản lý flash sale</h1>
        <Link href="/admin/flash-sales/new" className={buttonVariants({ className: "min-h-11 px-5" })}>Tạo chiến dịch</Link>
      </header>
      <label className="flex flex-wrap items-center gap-3 text-sm font-medium">
        Trạng thái
        <select className="h-11 rounded-lg border border-input bg-card px-3 focus-visible:outline-2 focus-visible:outline-ring"
          value={status ?? ""} onChange={(event) => router.push(adminCampaignHref(0, campaignStatuses.find((value) => value === event.target.value)))}>
          <option value="">Tất cả</option>
          {campaignStatuses.map((value) => <option key={value} value={value}>{campaignStatusLabels[value]}</option>)}
        </select>
      </label>
      {campaigns.isPending && <p role="status" className="rounded-2xl border bg-card p-6">Đang tải chiến dịch…</p>}
      {campaigns.isError && (
        <div role="alert" className="space-y-3 rounded-2xl border bg-card p-6">
          <p>{campaigns.error instanceof ApiError ? campaigns.error.message : "Không thể tải chiến dịch."}</p>
          <Button variant="outline" className="min-h-11" onClick={() => void campaigns.refetch()}>Thử lại</Button>
        </div>
      )}
      {!campaigns.isError && result && (result.items.length ? (
        <div role="region" aria-label="Danh sách chiến dịch" tabIndex={0} className="overflow-x-auto rounded-2xl border bg-card focus-visible:outline-2 focus-visible:outline-ring">
          <table className="w-full min-w-[38rem] text-left text-sm">
            <thead className="border-b bg-muted/60 text-muted-foreground">
              <tr><th scope="col" className="px-5 py-3">Chiến dịch</th><th scope="col" className="px-4 py-3">Trạng thái</th><th scope="col" className="px-4 py-3">Khung giờ Việt Nam</th><th scope="col" className="px-5 py-3 text-right">Suất đã bán</th></tr>
            </thead>
            <tbody className="divide-y">
              {result.items.map((sale) => (
                <tr key={sale.id} className="hover:bg-muted/40">
                  <th scope="row" className="px-5 py-2"><Link href={`/admin/flash-sales/${sale.id}${search ? `?${search}` : ""}`} className="inline-flex min-h-11 items-center font-semibold text-accent-foreground hover:underline">{sale.name}</Link></th>
                  <td className="px-4 py-2"><CampaignStatus status={sale.status} /></td>
                  <td className="space-y-1 px-4 py-3 text-muted-foreground"><time className="block" dateTime={sale.startsAt}>{formatCampaignTime(sale.startsAt)}</time><time className="block" dateTime={sale.endsAt}>{formatCampaignTime(sale.endsAt)}</time></td>
                  <td className="px-5 py-2 text-right font-semibold whitespace-nowrap tabular-nums">{sale.items.reduce((total, { item }) => total + item.sold, 0)} / {sale.items.reduce((total, { item }) => total + item.quota, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border bg-card p-6">
          <p>Không có chiến dịch phù hợp.</p>
          {page > 0 && <Link href={adminCampaignHref(0, status)} className="text-accent-foreground hover:underline">Về trang đầu</Link>}
        </div>
      ))}
      {!campaigns.isError && result && result.totalPages > 1 && page < result.totalPages && (
        <nav aria-label="Phân trang flash sale" className="flex flex-wrap items-center justify-end gap-3 text-sm">
          {page > 0 && <Link href={adminCampaignHref(page - 1, status)} className={pageLinkClass}>Trang trước</Link>}
          <span>Trang {page + 1} / {result.totalPages}</span>
          {page + 1 < result.totalPages && <Link href={adminCampaignHref(page + 1, status)} className={pageLinkClass}>Trang sau</Link>}
        </nav>
      )}
    </div>
  );
}

export default function AdminFlashSalesPage() {
  return <AdminAccess>{(userId) => <CampaignList key={userId} userId={userId} />}</AdminAccess>;
}
