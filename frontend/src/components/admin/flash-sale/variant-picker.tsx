"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { formMessage } from "@/components/admin/catalog/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { ApiError } from "@/lib/auth/auth-provider";
import { formatVnd } from "@/lib/format";

type VariantOption = components["schemas"]["VariantOption"];

export function VariantPicker({ userId, selected, disabled, onSelect }: {
  userId: number;
  selected: ReadonlySet<number>;
  disabled: boolean;
  onSelect: (variant: VariantOption) => void;
}) {
  const [q, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const search = useQuery({
    queryKey: ["flash-sale-variant-search", userId, q, page],
    enabled: Boolean(q),
    retry: false,
    queryFn: async ({ signal }) => {
      const { data, error, response } = await api.GET("/api/admin/products/variants/search", {
        params: { query: { q, page } }, signal,
      });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
  });
  const results = search.data;

  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5 sm:p-6">
      <h2 className="text-xl font-bold">Tìm biến thể</h2>
      <form role="search" className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
        event.preventDefault();
        const keyword = String(new FormData(event.currentTarget).get("q") ?? "").trim();
        if (keyword && keyword === q && page === 0) void search.refetch();
        setQuery(keyword);
        setPage(0);
      }}>
        <div className="w-full max-w-sm space-y-1">
          <label htmlFor="flash-variant-search" className="text-sm font-medium">Tên sản phẩm, biến thể hoặc SKU</label>
          <Input id="flash-variant-search" name="q" required maxLength={200} className="h-11" />
        </div>
        <Button type="submit" variant="outline" className="min-h-11">Tìm kiếm</Button>
      </form>
      {q && search.isPending && <p role="status" className="text-sm">Đang tìm biến thể…</p>}
      {search.isError && <p role="alert" className="text-sm text-destructive">{formMessage(search.error)}</p>}
      {!search.isError && results && (results.items.length ? (
        <ul className="divide-y border-y">
          {results.items.map((variant) => {
            const added = selected.has(variant.id);
            const unavailable = variant.stock === 0 || variant.price <= 1;
            return (
              <li key={variant.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold wrap-anywhere">{variant.productName} · {variant.name}</p>
                  <p className="text-xs text-muted-foreground wrap-anywhere">{variant.sku} · {formatVnd(variant.price)} · Tồn {variant.stock}</p>
                </div>
                <Button type="button" variant="outline" className="min-h-11" disabled={disabled || added || unavailable}
                  aria-label={added ? `Đã chọn ${variant.sku}` : unavailable ? `${variant.sku} không đủ điều kiện flash sale` : `Chọn ${variant.sku}`}
                  onClick={() => onSelect(variant)}>
                  {added ? "Đã chọn" : unavailable ? "Không thể chọn" : "Chọn"}
                </Button>
              </li>
            );
          })}
        </ul>
      ) : <p className="text-sm text-muted-foreground">Không tìm thấy biến thể phù hợp.</p>)}
      {!search.isError && results && results.totalPages > 1 && (
        <nav aria-label="Phân trang biến thể" className="flex flex-wrap items-center justify-end gap-3 text-sm">
          <Button type="button" variant="outline" className="min-h-11" disabled={page === 0} onClick={() => setPage(page - 1)}>Trang trước</Button>
          <span>Trang {page + 1} / {results.totalPages}</span>
          <Button type="button" variant="outline" className="min-h-11" disabled={page + 1 >= results.totalPages} onClick={() => setPage(page + 1)}>Trang sau</Button>
        </nav>
      )}
    </section>
  );
}
