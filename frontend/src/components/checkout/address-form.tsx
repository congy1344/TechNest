"use client";

import { useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CreditCardIcon, MoneyIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { components } from "@/lib/api/schema";
import { ApiError } from "@/lib/auth/auth-provider";
import { PROVINCES } from "@/lib/checkout/provinces";
import { checkoutSchema, type CheckoutInput } from "@/lib/checkout/schema";

type AddressFormProps = {
  defaultAddress: components["schemas"]["ShippingAddress"] | null;
  disabled: boolean;
  pending: boolean;
  onSubmit(input: CheckoutInput, paymentMethod: components["schemas"]["PlaceOrderRequest"]["paymentMethod"]): Promise<unknown>;
};

const fields = [
  { name: "recipientName", label: "Họ tên người nhận", autoComplete: "shipping name", maxLength: 100 },
  { name: "phone", label: "Số điện thoại", autoComplete: "shipping tel", maxLength: undefined },
  { name: "ward", label: "Phường/xã", autoComplete: "shipping address-level2", maxLength: 100 },
  { name: "addressLine", label: "Địa chỉ cụ thể", autoComplete: "shipping street-address", maxLength: 200 },
] as const;

export function AddressForm({ defaultAddress, disabled, pending, onSubmit }: AddressFormProps) {
  const submitting = useRef(false);
  const [paymentMethod, setPaymentMethod] = useState<components["schemas"]["PlaceOrderRequest"]["paymentMethod"]>("COD");
  const { register, control, handleSubmit, setError, clearErrors, formState: { errors, isSubmitting } } = useForm<CheckoutInput>({
    resolver: zodResolver(checkoutSchema),
    // Initialize once: a refreshed summary must not replace the customer's edits.
    defaultValues: { recipientName: "", phone: "", province: "", ward: "", addressLine: "", ...defaultAddress, note: "" },
  });
  const busy = pending || isSubmitting;

  async function submit(input: CheckoutInput) {
    if (submitting.current || disabled) return;
    submitting.current = true;
    clearErrors();
    try {
      await onSubmit(input, paymentMethod);
    } catch (error) {
      if (error instanceof ApiError) {
        for (const field of ["recipientName", "phone", "province", "ward", "addressLine", "note"] as const) {
          const message = error.errors[`shippingAddress.${field}`] ?? error.errors[field];
          if (message) setError(field, { message });
        }
        setError("root", { message: error.message });
      } else {
        setError("root", { message: "Không thể kết nối. Vui lòng thử lại." });
      }
    } finally {
      submitting.current = false;
    }
  }

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(submit)(event)} aria-busy={busy} className="space-y-8 rounded-2xl border border-border bg-card p-6 text-card-foreground sm:p-8">
      <fieldset disabled={disabled || busy} className="min-w-0 space-y-6">
        <legend className="mb-6 text-xl font-bold tracking-tight">Địa chỉ giao hàng</legend>
        <div className="grid gap-6 sm:grid-cols-2">
          {fields.slice(0, 2).map((field) => (
            <div key={field.name} className="min-w-0 space-y-2">
              <Label htmlFor={`checkout-${field.name}`}>{field.label}</Label>
              <Input {...register(field.name)} id={`checkout-${field.name}`} type={field.name === "phone" ? "tel" : "text"} autoComplete={field.autoComplete} maxLength={field.maxLength} required className="h-11 transition-none" aria-invalid={Boolean(errors[field.name])} aria-describedby={errors[field.name] ? `checkout-${field.name}-error` : undefined} />
              {errors[field.name] && <p id={`checkout-${field.name}-error`} role="alert" className="text-sm text-destructive">{errors[field.name]?.message}</p>}
            </div>
          ))}
          <div className="min-w-0 space-y-2">
            <Label htmlFor="checkout-province">Tỉnh/thành phố</Label>
            <Controller name="province" control={control} render={({ field }) => (
              <Select name={field.name} value={field.value || null} onValueChange={(value) => field.onChange(value ?? "")} disabled={disabled || busy}>
                <SelectTrigger id="checkout-province" ref={field.ref} onBlur={field.onBlur} aria-required="true" aria-invalid={Boolean(errors.province)} aria-describedby={errors.province ? "checkout-province-error" : undefined} className="min-h-11 w-full min-w-0 transition-none">
                  <SelectValue>{field.value || "Chọn tỉnh/thành phố"}</SelectValue>
                </SelectTrigger>
                <SelectContent className="animate-none motion-reduce:animate-none">
                  {PROVINCES.map((province) => <SelectItem key={province} value={province} className="min-h-11">{province}</SelectItem>)}
                </SelectContent>
              </Select>
            )} />
            {errors.province && <p id="checkout-province-error" role="alert" className="text-sm text-destructive">{errors.province.message}</p>}
          </div>
          {fields.slice(2).map((field) => (
            <div key={field.name} className={`min-w-0 space-y-2 ${field.name === "addressLine" ? "sm:col-span-2" : ""}`}>
              <Label htmlFor={`checkout-${field.name}`}>{field.label}</Label>
              <Input {...register(field.name)} id={`checkout-${field.name}`} autoComplete={field.autoComplete} maxLength={field.maxLength} required className="h-11 transition-none" aria-invalid={Boolean(errors[field.name])} aria-describedby={errors[field.name] ? `checkout-${field.name}-error` : undefined} />
              {errors[field.name] && <p id={`checkout-${field.name}-error`} role="alert" className="text-sm text-destructive">{errors[field.name]?.message}</p>}
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <Label htmlFor="checkout-note">Ghi chú (không bắt buộc)</Label>
          <Textarea {...register("note")} id="checkout-note" maxLength={500} rows={3} className="min-h-24 resize-y transition-none" aria-invalid={Boolean(errors.note)} aria-describedby={errors.note ? "checkout-note-error" : undefined} />
          {errors.note && <p id="checkout-note-error" role="alert" className="text-sm text-destructive">{errors.note.message}</p>}
        </div>
      </fieldset>
      <fieldset disabled={disabled || busy} className="min-w-0 space-y-4">
        <legend id="checkout-payment-label" className="mb-4 text-xl font-bold tracking-tight">Phương thức thanh toán</legend>
        <RadioGroup name="paymentMethod" value={paymentMethod} onValueChange={(value) => {
          if (value === "COD" || value === "VNPAY") setPaymentMethod(value);
        }} disabled={disabled || busy} aria-labelledby="checkout-payment-label">
          <Label htmlFor="checkout-cod" className="flex min-h-11 cursor-pointer gap-3 rounded-lg border border-border p-4 leading-relaxed">
            <RadioGroupItem id="checkout-cod" value="COD" className="after:-inset-4" />
            <MoneyIcon weight="regular" aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
            <span>Thanh toán khi nhận hàng (COD)</span>
          </Label>
          <Label htmlFor="checkout-vnpay" className="flex min-h-11 cursor-pointer gap-3 rounded-lg border border-border p-4 leading-relaxed">
            <RadioGroupItem id="checkout-vnpay" value="VNPAY" className="after:-inset-4" aria-describedby="checkout-vnpay-hint" />
            <CreditCardIcon weight="regular" aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
            <span className="space-y-1"><span className="block">VNPay</span><span id="checkout-vnpay-hint" className="block text-sm font-normal text-muted-foreground">ATM, QR, thẻ quốc tế</span></span>
          </Label>
        </RadioGroup>
      </fieldset>
      {errors.root && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}
      <Button type="submit" disabled={disabled || busy} aria-busy={busy} className="min-h-11 w-full rounded-full px-6 transition-none">{busy ? "Đang đặt hàng…" : "Đặt hàng"}</Button>
    </form>
  );
}

export function AddressFormSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-8 rounded-2xl border border-border bg-card p-6 sm:p-8">
      <Skeleton className="h-7 w-48 animate-none" />
      <div className="grid gap-6 sm:grid-cols-2">
        {[0, 1, 2, 3, 4].map((field) => <div key={field} className={`space-y-2 ${field === 4 ? "sm:col-span-2" : ""}`}><Skeleton className="h-4 w-28 animate-none" /><Skeleton className="h-11 w-full animate-none" /></div>)}
      </div>
      <div className="space-y-2"><Skeleton className="h-4 w-48 animate-none" /><Skeleton className="h-24 w-full animate-none" /></div>
      <div className="space-y-4"><Skeleton className="h-7 w-56 animate-none" /><Skeleton className="h-14 w-full animate-none" /></div>
      <Skeleton className="h-11 w-full animate-none rounded-full" />
    </div>
  );
}
