"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Field, formMessage } from "@/components/admin/catalog/fields";
import { CampaignStatus } from "@/components/admin/flash-sale/campaign-status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/auth/auth-provider";
import { adminCampaignFilters, adminCampaignHref, formatCampaignTime } from "@/lib/flash-sale/admin";
import { formatVnd } from "@/lib/format";
import { AdminAccess } from "../../admin-access";

function CampaignDetail({ id, userId }: { id: number; userId: number }) {
  const client = useQueryClient();
  const { page, status } = adminCampaignFilters(useSearchParams());
  const key = ["admin-flash-sale", userId, id] as const;
  const validId = Number.isSafeInteger(id) && id > 0;
  const campaign = useQuery({
    queryKey: key,
    enabled: validId,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const { data, error, response } = await api.GET("/api/admin/flash-sales/{id}", { params: { path: { id } }, signal });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
  });
  const rename = useMutation({
    mutationFn: async (name: string) => {
      const { response, error } = await api.PATCH("/api/admin/flash-sales/{id}", { params: { path: { id } }, body: { name } });
      if (!response.ok) throw new ApiError(response.status, error);
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
        client.invalidateQueries({ queryKey: ["admin-flash-sales", userId] }),
        client.invalidateQueries({ queryKey: ["flash-sales"] }),
      ]);
      toast.success("Đã đổi tên chiến dịch");
    },
  });

  const back = <Link href={adminCampaignHref(page, status)} className="inline-flex min-h-11 items-center text-sm text-accent-foreground hover:underline">Về danh sách chiến dịch</Link>;
  if (!validId || campaign.error instanceof ApiError && campaign.error.status === 404) {
    return <div className="space-y-4">{back}<h1 className="text-2xl font-bold">Không tìm thấy chiến dịch flash sale</h1></div>;
  }
  if (campaign.isError) {
    return <div className="space-y-4">{back}<p role="alert">{formMessage(campaign.error)}</p><Button className="min-h-11" variant="outline" onClick={() => void campaign.refetch()}>Thử lại</Button></div>;
  }
  if (!campaign.data) return <p role="status">Đang tải chi tiết chiến dịch…</p>;
  const sale = campaign.data;
  const nameError = rename.error instanceof ApiError ? rename.error.errors.name : undefined;

  return (
    <div className="space-y-6">
      {back}
      <header className="space-y-2">
        <h1 className="text-[32px] font-bold tracking-tight wrap-anywhere md:text-[40px]">{sale.name}</h1>
        <CampaignStatus status={sale.status} />
      </header>
      <section className="grid gap-6 rounded-2xl border bg-card p-5 md:grid-cols-2 md:p-6">
        <div className="space-y-3">
          <h2 className="text-xl font-bold">Khung giờ Việt Nam</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex flex-wrap justify-between gap-3"><dt className="text-muted-foreground">Bắt đầu</dt><dd><time dateTime={sale.startsAt}>{formatCampaignTime(sale.startsAt)}</time></dd></div>
            <div className="flex flex-wrap justify-between gap-3"><dt className="text-muted-foreground">Kết thúc</dt><dd><time dateTime={sale.endsAt}>{formatCampaignTime(sale.endsAt)}</time></dd></div>
          </dl>
        </div>
        <form key={sale.name} className="space-y-3" aria-busy={rename.isPending} onSubmit={(event) => {
          event.preventDefault();
          if (rename.isPending) return;
          const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
          if (name !== sale.name) rename.mutate(name);
        }}>
          <Field label="Tên chiến dịch" error={nameError}>{(props) => <Input {...props} name="name" required maxLength={100} defaultValue={sale.name} disabled={rename.isPending} className="h-11" />}</Field>
          {rename.isError && !nameError && <p role="alert" className="text-sm text-destructive">{formMessage(rename.error)}</p>}
          <Button type="submit" variant="outline" className="min-h-11" disabled={rename.isPending}>{rename.isPending ? "Đang lưu…" : "Lưu tên chiến dịch"}</Button>
        </form>
      </section>
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">Biến thể và số suất</h2>
          <Button variant="outline" className="min-h-11" disabled={campaign.isFetching} onClick={() => void campaign.refetch()}>Cập nhật số liệu</Button>
        </div>
        <div role="region" aria-label="Biến thể flash sale" tabIndex={0} className="overflow-x-auto rounded-2xl border bg-card focus-visible:outline-2 focus-visible:outline-ring">
          <table className="w-full min-w-[41rem] text-left text-sm">
            <thead className="border-b bg-muted/60 text-muted-foreground">
              <tr><th scope="col" className="px-5 py-3">Biến thể</th><th scope="col" className="px-4 py-3">Giá flash sale</th><th scope="col" className="px-4 py-3 text-right">Đã bán / Tổng suất</th><th scope="col" className="px-4 py-3 text-right">Tồn thực tế</th><th scope="col" className="px-5 py-3 text-right">Giới hạn mỗi khách</th></tr>
            </thead>
            <tbody className="divide-y">
              {sale.items.map(({ item, stock, sku, archived }) => (
                <tr key={item.id}>
                  <th scope="row" className="px-5 py-4">
                    <p>{item.productName}</p><p className="text-xs font-normal text-muted-foreground">{item.variantName} · {sku}</p>
                    {archived && <p className="mt-1 text-xs font-normal text-muted-foreground">Sản phẩm đã lưu trữ</p>}
                    {sale.status !== "ENDED" && stock < item.quota - item.sold && (
                      <p className="mt-1 text-xs font-medium text-destructive">{stock === 0 ? "Hết tồn thực tế dù vẫn còn suất." : "Tồn thực tế thấp hơn số suất còn lại."}</p>
                    )}
                  </th>
                  <td className="px-4 py-4 whitespace-nowrap tabular-nums"><div className="font-semibold">{formatVnd(item.salePrice)}</div><div className="text-xs text-muted-foreground line-through">{formatVnd(item.originalPrice)}</div></td>
                  <td className="px-4 py-4 text-right tabular-nums">{item.sold} / {item.quota}</td>
                  <td className="px-4 py-4 text-right tabular-nums">{stock}</td>
                  <td className="px-5 py-4 text-right tabular-nums">{item.perUserLimit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default function AdminFlashSaleDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <AdminAccess>{(userId) => <CampaignDetail key={`${userId}:${id}`} id={Number(id)} userId={userId} />}</AdminAccess>;
}
