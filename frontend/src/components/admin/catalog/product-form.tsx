"use client";

import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { ApiError } from "@/lib/auth/auth-provider";
import { parseCatalogObject } from "@/lib/catalog/admin-form";
import { Field, formMessage } from "./fields";

type ProductInput = components["schemas"]["ProductInput"];
type AdminProduct = components["schemas"]["AdminProduct"];

export function ProductForm({ userId, current, onSave }: {
  userId: number;
  current?: AdminProduct;
  onSave: (slug: string, body: ProductInput) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const options = useQuery({
    queryKey: ["admin-catalog-options", userId],
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const { data, error, response } = await api.GET("/api/admin/products/options", { signal });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      return data;
    },
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setMessage("");
    setErrors({});
    const values = new FormData(event.currentTarget);
    const field = (name: string) => String(values.get(name) ?? "");
    let specs;
    try {
      specs = parseCatalogObject(field("specs"));
    } catch (error) {
      setErrors({ specs: formMessage(error) });
      return;
    }
    setPending(true);
    try {
      await onSave(field("slug"), {
        name: field("name").trim(), brand: field("brand"), category: field("category"),
        description: field("description"), specs,
        images: field("images").split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
      });
    } catch (error) {
      setMessage(formMessage(error));
      if (error instanceof ApiError) {
        setErrors(Object.fromEntries(Object.entries(error.errors).map(([key, value]) => [key.replace(/^product\./, "").split(/[.\[]/, 1)[0], value])));
      }
    } finally {
      setPending(false);
    }
  }

  if (!options.data) {
    return options.isError ? (
      <div role="alert" className="space-y-3"><p>{formMessage(options.error)}</p><Button variant="outline" onClick={() => void options.refetch()}>Thử lại</Button></div>
    ) : <p role="status">Đang tải hãng và danh mục…</p>;
  }
  const { brands, categories } = options.data;
  const initial = current?.product;
  const selectClass = "h-11 w-full rounded-lg border border-input bg-card px-3 focus-visible:outline-2 focus-visible:outline-ring";

  return (
    <form onSubmit={(event) => void submit(event)} aria-busy={pending} className="space-y-5">
      <fieldset disabled={pending} className="space-y-5">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Tên sản phẩm" error={errors.name}>{(props) => <Input {...props} name="name" required maxLength={200} defaultValue={initial?.name} className="h-11" />}</Field>
          <Field label="Slug" error={errors.slug}>{(props) => <Input {...props} name="slug" required readOnly={!!current} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={160} defaultValue={current?.slug} placeholder="vd: ban-phim-co" className="h-11" />}</Field>
          <Field label="Hãng" error={errors.brand}>{(props) => <select {...props} name="brand" required defaultValue={initial?.brand ?? ""} className={selectClass}><option value="">Chọn hãng</option>{brands.map((brand) => <option key={brand.slug} value={brand.slug}>{brand.name}</option>)}</select>}</Field>
          <Field label="Danh mục" error={errors.category}>{(props) => <select {...props} name="category" required defaultValue={initial?.category ?? ""} className={selectClass}><option value="">Chọn danh mục</option>{categories.map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}</select>}</Field>
        </div>
        <Field label="Mô tả" error={errors.description}>{(props) => <Textarea {...props} name="description" rows={4} maxLength={10000} defaultValue={initial?.description} />}</Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Thông số kỹ thuật (JSON)" error={errors.specs}>{(props) => <Textarea {...props} name="specs" rows={5} defaultValue={initial ? JSON.stringify(initial.specs, null, 2) : ""} placeholder={'{"ram": "16GB"}'} className="font-mono" />}</Field>
          <Field label="URL ảnh (mỗi dòng một ảnh, theo thứ tự hiển thị)" error={errors.images}>{(props) => <Textarea {...props} name="images" rows={5} defaultValue={initial?.images.join("\n")} placeholder="https://images.unsplash.com/…" />}</Field>
        </div>
      </fieldset>
      {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
      <Button type="submit" disabled={pending} className="min-h-11 px-5">{pending ? "Đang lưu…" : current ? "Lưu thông tin" : "Tạo sản phẩm"}</Button>
    </form>
  );
}
