"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { formMessage } from "@/components/admin/catalog/fields";
import { ProductForm } from "@/components/admin/catalog/product-form";
import { StockEditor, VariantEditor } from "@/components/admin/catalog/variant-editor";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/auth/auth-provider";
import { formatVnd } from "@/lib/format";
import { AdminAccess } from "../../admin-access";

function ProductEditor({ id, userId }: { id: number; userId: number }) {
  const queries = useQueryClient();
  const key = ["admin-product", userId, id] as const;
  const product = useQuery({
    queryKey: key,
    gcTime: 0,
    retry: false,
    enabled: Number.isSafeInteger(id) && id > 0,
    queryFn: async ({ signal }) => {
      const { data, error, response } = await api.GET("/api/admin/products/{id}", { params: { path: { id } }, signal });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
  });

  async function refresh() {
    await Promise.all([
      queries.invalidateQueries({ queryKey: key }),
      queries.invalidateQueries({ queryKey: ["admin-products", userId] }),
    ]);
  }

  const archive = useMutation({
    mutationFn: async () => {
      const { error, response } = await api.DELETE("/api/admin/products/{id}", { params: { path: { id } } });
      if (!response.ok) throw new ApiError(response.status, error);
    },
    onSuccess: async () => {
      await refresh();
      toast.success("Đã lưu trữ sản phẩm");
    },
    onError: (error) => toast.error(formMessage(error)),
  });
  const back = <Link href="/admin/products" className="inline-flex min-h-11 items-center text-sm text-accent-foreground hover:underline">Về danh sách sản phẩm</Link>;

  if (!Number.isSafeInteger(id) || id < 1 || product.error instanceof ApiError && product.error.status === 404) {
    return <div className="space-y-3">{back}<h1 className="text-2xl font-bold">Không tìm thấy sản phẩm</h1></div>;
  }
  if (product.isError) {
    return <div className="space-y-3">{back}<p role="alert">{formMessage(product.error)}</p><Button variant="outline" onClick={() => void product.refetch()}>Thử lại</Button></div>;
  }
  if (!product.data) return <p role="status">Đang tải chi tiết sản phẩm…</p>;
  const detail = product.data;

  return (
    <div className="max-w-5xl space-y-6">
      {back}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <h1 className="text-[32px] font-bold tracking-tight wrap-anywhere">{detail.product.name}</h1>
          {detail.archived ? <Badge variant="outline">Đã lưu trữ</Badge> : <p className="text-sm text-muted-foreground">{detail.slug}</p>}
        </div>
        {!detail.archived && (
          <AlertDialog>
            <AlertDialogTrigger render={<Button variant="outline" className="min-h-11" disabled={archive.isPending} />}>Lưu trữ sản phẩm</AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Lưu trữ sản phẩm này?</AlertDialogTitle>
                <AlertDialogDescription>Sản phẩm sẽ ngừng bán. Các đơn hàng đã đặt vẫn giữ nguyên thông tin.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="min-h-11">Giữ sản phẩm</AlertDialogCancel>
                <AlertDialogAction variant="destructive" className="min-h-11" onClick={() => archive.mutate()}>Xác nhận lưu trữ</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </header>
      <section className="space-y-4 rounded-2xl border bg-card p-5 sm:p-6">
        <h2 className="text-xl font-bold">Thông tin sản phẩm</h2>
        {detail.archived ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Slug</dt><dd>{detail.slug}</dd></div>
            <div><dt className="text-muted-foreground">Hãng và danh mục</dt><dd>{detail.product.brand} · {detail.product.category}</dd></div>
            <div className="sm:col-span-2"><dt className="text-muted-foreground">Mô tả</dt><dd className="whitespace-pre-wrap">{detail.product.description}</dd></div>
          </dl>
        ) : (
          <ProductForm userId={userId} current={detail} onSave={async (_, body) => {
            const { error, response } = await api.PATCH("/api/admin/products/{id}", { params: { path: { id } }, body });
            if (!response.ok) throw new ApiError(response.status, error);
            await refresh();
            toast.success("Đã lưu thông tin sản phẩm");
          }} />
        )}
      </section>
      <section className="space-y-4">
        <h2 className="text-xl font-bold">Biến thể và tồn kho</h2>
        {detail.variants.length === 0 && <p className="text-sm text-muted-foreground">Sản phẩm chưa có biến thể.</p>}
        {detail.variants.map((variant) => (
          <article key={variant.id} className="space-y-4 rounded-2xl border bg-card p-5">
            <header className="flex flex-wrap justify-between gap-3">
              <div className="min-w-0"><h3 className="font-semibold wrap-anywhere">{variant.name}</h3><p className="text-sm text-muted-foreground wrap-anywhere">{variant.sku} · {formatVnd(variant.price)}</p></div>
              <Badge variant="outline" className="h-fit px-3 py-1 tabular-nums">Tồn kho: {variant.stock}</Badge>
            </header>
            {!detail.archived && (
              <>
                <details className="text-sm">
                  <summary className="min-h-11 cursor-pointer py-3 font-medium text-accent-foreground">Sửa biến thể</summary>
                  <VariantEditor id={id} variant={variant} onSaved={refresh} />
                </details>
                <StockEditor id={id} variant={variant} onSaved={refresh} />
              </>
            )}
          </article>
        ))}
        {!detail.archived && (
          <details className="rounded-2xl border bg-card px-5 py-2">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold">Thêm biến thể</summary>
            <div className="pb-4"><VariantEditor id={id} onSaved={refresh} /></div>
          </details>
        )}
      </section>
    </div>
  );
}

export default function AdminProductPage() {
  const { id } = useParams<{ id: string }>();
  return <AdminAccess>{(userId) => <ProductEditor key={`${userId}:${id}`} id={Number(id)} userId={userId} />}</AdminAccess>;
}
