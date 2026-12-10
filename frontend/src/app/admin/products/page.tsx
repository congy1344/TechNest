"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/auth/auth-provider";
import { adminProductsHref } from "@/lib/catalog/admin-form";
import { AdminAccess } from "../admin-access";

function ProductList({ userId }: { userId: number }) {
  const router = useRouter();
  const params = useSearchParams();
  const q = (params.get("q") ?? "").trim().slice(0, 200);
  const rawPage = params.get("page") ?? "";
  const page = /^\d+$/.test(rawPage) && Number(rawPage) <= 2_147_483_647 ? Number(rawPage) : 0;
  const products = useQuery({
    queryKey: ["admin-products", userId, page, q],
    retry: false,
    queryFn: async ({ signal }) => {
      const { data, error, response } = await api.GET("/api/admin/products", { params: { query: { page, q } }, signal });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
  });
  const data = products.data;
  const paginationClass = buttonVariants({ variant: "outline", className: "min-h-11" });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[32px] leading-tight font-bold tracking-tight md:text-[40px]">Quản lý sản phẩm</h1>
        <Link href="/admin/products/new" className={buttonVariants({ className: "min-h-11 px-5" })}>Thêm sản phẩm</Link>
      </header>
      <form key={q} role="search" className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
        event.preventDefault();
        const query = String(new FormData(event.currentTarget).get("q") ?? "").trim();
        router.push(adminProductsHref(0, query));
      }}>
        <div className="w-full max-w-sm space-y-1">
          <label htmlFor="admin-product-search" className="text-sm font-medium">Tên sản phẩm hoặc SKU</label>
          <Input id="admin-product-search" name="q" defaultValue={q} maxLength={200} className="h-11" />
        </div>
        <Button type="submit" variant="outline" className="min-h-11">Tìm kiếm</Button>
        {q && <Link href={adminProductsHref(0, "")} className="inline-flex min-h-11 items-center text-sm text-accent-foreground hover:underline">Xóa tìm kiếm</Link>}
      </form>
      {products.isPending && <p role="status" className="rounded-2xl border bg-card p-6">Đang tải sản phẩm…</p>}
      {products.isError && (
        <div role="alert" className="space-y-3 rounded-2xl border bg-card p-6">
          <p>{products.error instanceof ApiError ? products.error.message : "Không thể tải sản phẩm."}</p>
          <Button variant="outline" onClick={() => void products.refetch()} className="min-h-11">Thử lại</Button>
        </div>
      )}
      {!products.isError && data && (
        <>
          {data.items.length ? (
            <div role="region" aria-label="Danh sách sản phẩm" tabIndex={0} className="overflow-x-auto rounded-2xl border bg-card focus-visible:outline-2 focus-visible:outline-ring">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead className="border-b bg-muted/60 text-muted-foreground">
                  <tr><th scope="col" className="px-5 py-3">Sản phẩm</th><th scope="col" className="px-4 py-3">Danh mục</th><th scope="col" className="px-4 py-3">Trạng thái</th><th scope="col" className="px-4 py-3 text-right">Biến thể</th><th scope="col" className="px-5 py-3 text-right">Tồn kho</th></tr>
                </thead>
                <tbody className="divide-y">
                  {data.items.map((product) => (
                    <tr key={product.id} className="hover:bg-muted/40">
                      <th scope="row" className="px-5 py-2">
                        <Link href={`/admin/products/${product.id}`} className="flex min-h-11 flex-col justify-center font-semibold text-accent-foreground hover:underline">{product.name}<span className="text-xs font-normal text-muted-foreground">{product.brand}</span></Link>
                      </th>
                      <td className="px-4 py-2">{product.category}</td>
                      <td className="px-4 py-2"><Badge variant={product.archived ? "outline" : "secondary"}>{product.archived ? "Đã lưu trữ" : product.variantCount ? "Đang bán" : "Chưa có biến thể"}</Badge></td>
                      <td className="px-4 py-2 text-right tabular-nums">{product.variantCount}</td>
                      <td className="px-5 py-2 text-right font-semibold tabular-nums">{product.stock}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border bg-card p-6">
              <p>Không có sản phẩm phù hợp.</p>
              {page > 0 && <Link className="text-accent-foreground hover:underline" href={adminProductsHref(0, q)}>Về trang đầu</Link>}
            </div>
          )}
          {data.totalPages > 1 && page < data.totalPages && (
            <nav aria-label="Phân trang sản phẩm" className="flex items-center justify-end gap-3 text-sm">
              {page > 0 && <Link className={paginationClass} href={adminProductsHref(page - 1, q)}>Trang trước</Link>}
              <span>Trang {page + 1} / {data.totalPages}</span>
              {page + 1 < data.totalPages && <Link className={paginationClass} href={adminProductsHref(page + 1, q)}>Trang sau</Link>}
            </nav>
          )}
        </>
      )}
    </div>
  );
}

export default function AdminProductsPage() {
  return <AdminAccess>{(userId) => <ProductList key={userId} userId={userId} />}</AdminAccess>;
}
