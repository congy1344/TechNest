"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ProductForm } from "@/components/admin/catalog/product-form";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/auth/auth-provider";
import { AdminAccess } from "../../admin-access";

export default function NewAdminProductPage() {
  const router = useRouter();
  const queries = useQueryClient();
  return (
    <AdminAccess>{(userId) => (
      <div className="max-w-4xl space-y-5">
        <Link href="/admin/products" className="inline-flex min-h-11 items-center text-sm text-accent-foreground hover:underline">Về danh sách sản phẩm</Link>
        <h1 className="text-[32px] font-bold tracking-tight">Thêm sản phẩm</h1>
        <div className="rounded-2xl border bg-card p-5 sm:p-6">
          <ProductForm userId={userId} onSave={async (slug, product) => {
            const { data, error, response } = await api.POST("/api/admin/products", { body: { slug, product } });
            if (!response.ok || !data) throw new ApiError(response.status, error);
            await queries.invalidateQueries({ queryKey: ["admin-products", userId] });
            router.replace(`/admin/products/${data.id}`);
          }} />
        </div>
      </div>
    )}</AdminAccess>
  );
}
