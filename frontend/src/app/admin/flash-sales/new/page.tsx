"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Field, formMessage } from "@/components/admin/catalog/fields";
import { VariantPicker } from "@/components/admin/flash-sale/variant-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { ApiError } from "@/lib/auth/auth-provider";
import { vietnamDateTimeToIso } from "@/lib/flash-sale/admin";
import { formatVnd } from "@/lib/format";
import { AdminAccess } from "../../admin-access";

type VariantOption = components["schemas"]["VariantOption"];
const maxItems = 20;
const maxDuration = 7 * 24 * 60 * 60 * 1000;

function CampaignForm({ userId }: { userId: number }) {
  const router = useRouter();
  const client = useQueryClient();
  const submitLock = useRef(false);
  const [selected, setSelected] = useState<VariantOption[]>([]);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLock.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const name = String(values.get("name") ?? "").trim();
    const startsAt = vietnamDateTimeToIso(String(values.get("startsAt") ?? ""));
    const endsAt = vietnamDateTimeToIso(String(values.get("endsAt") ?? ""));
    setMessage("");
    const validation: Record<string, string> = {};
    if (!name) validation.name = "Vui lòng nhập tên chiến dịch.";
    if (!startsAt) validation.startsAt = "Chọn giờ bắt đầu hợp lệ.";
    if (!endsAt) validation.endsAt = "Chọn giờ kết thúc hợp lệ.";
    if (startsAt && endsAt) {
      const duration = Date.parse(endsAt) - Date.parse(startsAt);
      if (duration <= 0) validation.endsAt = "Giờ kết thúc phải sau giờ bắt đầu.";
      if (duration > maxDuration) validation.endsAt = "Chiến dịch kéo dài tối đa 7 ngày.";
    }
    if (!selected.length) validation.items = "Chọn ít nhất một biến thể.";
    setErrors(validation);
    if (Object.keys(validation).length || !startsAt || !endsAt) return;

    const items = selected.map(({ id }) => ({
      variantId: id,
      salePrice: Number(values.get(`salePrice-${id}`)),
      quota: Number(values.get(`quota-${id}`)),
      perUserLimit: Number(values.get(`perUserLimit-${id}`)),
    }));
    submitLock.current = true;
    setPending(true);
    try {
      const { data, error, response } = await api.POST("/api/admin/flash-sales", { body: { name, startsAt, endsAt, items } });
      if (!response.ok || !data) throw new ApiError(response.status, error);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["admin-flash-sales", userId] }),
        client.invalidateQueries({ queryKey: ["flash-sales"] }),
      ]);
      form.reset();
      setSelected([]);
      router.replace(`/admin/flash-sales/${data.id}`);
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.errors);
      setMessage(formMessage(error));
    } finally {
      submitLock.current = false;
      setPending(false);
    }
  }

  return (
    <div className="max-w-5xl space-y-5">
      <Link href="/admin/flash-sales" className="inline-flex min-h-11 items-center text-sm text-accent-foreground hover:underline">Về danh sách chiến dịch</Link>
      <h1 className="text-[32px] font-bold tracking-tight md:text-[40px]">Tạo chiến dịch flash sale</h1>
      <VariantPicker userId={userId} selected={new Set(selected.map((variant) => variant.id))} disabled={pending || selected.length >= maxItems}
        onSelect={(variant) => setSelected((current) => current.length >= maxItems || current.some(({ id }) => id === variant.id) ? current : [...current, variant])} />
      <form className="space-y-5" aria-busy={pending} onSubmit={(event) => void submit(event)}>
        <fieldset disabled={pending} className="grid gap-4 rounded-2xl border bg-card p-5 sm:grid-cols-2 sm:p-6">
          <legend className="sr-only">Lịch chiến dịch</legend>
          <div className="sm:col-span-2">
            <Field label="Tên chiến dịch" error={errors.name}>{(props) => <Input {...props} name="name" required maxLength={100} className="h-11" />}</Field>
          </div>
          <Field label="Bắt đầu (giờ Việt Nam)" error={errors.startsAt}>{(props) => <Input {...props} name="startsAt" type="datetime-local" required className="h-11" />}</Field>
          <Field label="Kết thúc (giờ Việt Nam)" error={errors.endsAt}>{(props) => <Input {...props} name="endsAt" type="datetime-local" required className="h-11" />}</Field>
        </fieldset>
        <section className="space-y-4">
          <h2 className="text-xl font-bold">Biến thể đã chọn <span className="text-sm font-medium text-muted-foreground">{selected.length} / {maxItems}</span></h2>
          {errors.items && <p role="alert" className="text-sm text-destructive">{errors.items}</p>}
          {selected.map((variant, index) => (
            <fieldset key={variant.id} disabled={pending} className="space-y-3 rounded-2xl border bg-card p-5">
              <legend className="sr-only">{variant.sku}</legend>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-semibold wrap-anywhere">{variant.productName} · {variant.name}</h3>
                  <p className="text-sm text-muted-foreground">{variant.sku} · Giá gốc {formatVnd(variant.price)} · Tồn {variant.stock}</p>
                </div>
                <Button type="button" variant="ghost" className="min-h-11" aria-label={`Bỏ chọn ${variant.sku}`} onClick={() => {
                  setSelected((current) => current.filter(({ id }) => id !== variant.id));
                  setErrors({});
                }}>Bỏ chọn</Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Giá flash sale (₫)" error={errors[`items[${index}].salePrice`]}>{(props) => <Input {...props} required name={`salePrice-${variant.id}`} type="number" min={1} max={variant.price - 1} step={1} className="h-11" />}</Field>
                <Field label="Số suất" error={errors[`items[${index}].quota`]}>{(props) => <Input {...props} required name={`quota-${variant.id}`} type="number" min={1} max={variant.stock} defaultValue={1} step={1} className="h-11" />}</Field>
                <Field label="Giới hạn mỗi khách" error={errors[`items[${index}].perUserLimit`]}>{(props) => <Input {...props} required name={`perUserLimit-${variant.id}`} type="number" min={1} max={5} defaultValue={1} step={1} className="h-11" />}</Field>
              </div>
            </fieldset>
          ))}
        </section>
        {message && <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{message}</p>}
        <Button type="submit" disabled={pending} className="min-h-11 px-5">{pending ? "Đang tạo…" : "Tạo chiến dịch"}</Button>
      </form>
    </div>
  );
}

export default function NewAdminFlashSalePage() {
  const { bfcacheId } = useRouter();
  return <AdminAccess>{(userId) => <CampaignForm key={`${userId}:${bfcacheId}`} userId={userId} />}</AdminAccess>;
}
