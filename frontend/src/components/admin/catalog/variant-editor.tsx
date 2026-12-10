"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { ApiError } from "@/lib/auth/auth-provider";
import { parseVariantAttributes } from "@/lib/catalog/admin-form";
import { Field, formMessage } from "./fields";

type Variant = components["schemas"]["VariantResponse"];

export function VariantEditor({ id, variant, onSaved }: {
  id: number;
  variant?: Variant;
  onSaved: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setErrors({});
    setMessage("");
    const form = event.currentTarget;
    const values = new FormData(form);
    let attributes;
    try {
      attributes = parseVariantAttributes(String(values.get("attributes") ?? ""));
    } catch (error) {
      setErrors({ attributes: formMessage(error) });
      return;
    }
    const body = {
      sku: String(values.get("sku")).trim(), name: String(values.get("name")).trim(), attributes,
      price: Number(values.get("price")), compareAtPrice: values.get("compareAtPrice") ? Number(values.get("compareAtPrice")) : null,
    };
    setPending(true);
    try {
      const { response, error } = variant
        ? await api.PATCH("/api/admin/products/{id}/variants/{variantId}", { params: { path: { id, variantId: variant.id } }, body })
        : await api.POST("/api/admin/products/{id}/variants", { params: { path: { id } }, body });
      if (!response.ok) throw new ApiError(response.status, error);
      await onSaved();
      if (!variant) form.reset();
      setMessage(variant ? "Đã lưu biến thể." : "Đã thêm biến thể. Có thể nhập tồn ở dòng biến thể mới.");
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.errors);
      setErrors((current) => ({ ...current, submit: formMessage(error) }));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} aria-busy={pending} className="space-y-4">
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <Field label="SKU" error={errors.sku}>{(props) => <Input {...props} name="sku" required maxLength={60} defaultValue={variant?.sku} className="h-11" />}</Field>
        <Field label="Tên biến thể" error={errors.name}>{(props) => <Input {...props} name="name" required maxLength={120} defaultValue={variant?.name} className="h-11" />}</Field>
        <Field label="Giá bán (₫)" error={errors.price}>{(props) => <Input {...props} name="price" required type="number" min={1} max={10_000_000_000_000} step={1} defaultValue={variant?.price} className="h-11" />}</Field>
        <Field label="Giá niêm yết (₫)" error={errors.compareAtPrice}>{(props) => <Input {...props} name="compareAtPrice" type="number" min={1} max={10_000_000_000_000} step={1} defaultValue={variant?.compareAtPrice ?? ""} className="h-11" />}</Field>
        <div className="sm:col-span-2">
          <Field label="Thuộc tính (JSON)" error={errors.attributes}>{(props) => <Textarea {...props} name="attributes" rows={3} defaultValue={variant ? JSON.stringify(variant.attributes, null, 2) : ""} placeholder={'{"Màu": "Bạc"}'} className="font-mono" />}</Field>
        </div>
      </fieldset>
      {errors.submit && <p role="alert" className="text-sm text-destructive">{errors.submit}</p>}
      {message && <p role="status" className="text-sm text-success">{message}</p>}
      <Button type="submit" disabled={pending} variant="outline" className="min-h-11 px-5">{pending ? "Đang lưu…" : variant ? "Lưu biến thể" : "Thêm biến thể"}</Button>
    </form>
  );
}

export function StockEditor({ id, variant, onSaved }: { id: number; variant: Variant; onSaved: () => Promise<void> }) {
  const attempt = useRef<{ delta: number; clientRequestId: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const delta = Number(new FormData(form).get("delta"));
    setMessage("");
    setError("");
    if (!Number.isInteger(delta) || delta === 0) {
      setError("Nhập số nguyên khác 0.");
      return;
    }
    if (attempt.current?.delta !== delta) attempt.current = { delta, clientRequestId: crypto.randomUUID() };
    setPending(true);
    try {
      const result = await api.POST("/api/admin/products/{id}/variants/{variantId}/stock-adjustments", {
        params: { path: { id, variantId: variant.id } }, body: attempt.current,
      });
      if (!result.response.ok || !result.data) throw new ApiError(result.response.status, result.error);
      attempt.current = null;
      form.reset();
      await onSaved();
      setMessage(`Đã ghi nhận. Tồn sau giao dịch: ${result.data.stock}.`);
    } catch (failure) {
      setError(formMessage(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} aria-busy={pending} className="space-y-2 border-t pt-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label={`Điều chỉnh tồn · ${variant.sku}`} error={error}>{(props) => <Input {...props} name="delta" type="number" step="1" min={-2_147_483_648} max={2_147_483_647} required disabled={pending} placeholder="vd: 5 hoặc -2" className="h-11 w-44" />}</Field>
        <Button type="submit" disabled={pending} className="min-h-11">{pending ? "Đang lưu…" : "Áp dụng"}</Button>
      </div>
      {message && <p role="status" className="text-sm text-success">{message}</p>}
    </form>
  );
}
