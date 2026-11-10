"use client";

import { MinusIcon, PlusIcon } from "@phosphor-icons/react";
import { Button } from "../ui/button";

export function QuantityStepper({ quantity, maxQuantity, onChange, disabled = false }: {
  quantity: number;
  maxQuantity: number;
  onChange(quantity: number): void;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label="Số lượng" className="inline-flex items-center rounded-full border border-border">
      <Button type="button" variant="ghost" size="icon" className="size-11 rounded-full transition-none" aria-label="Giảm số lượng" disabled={disabled || maxQuantity < 1 || quantity <= 1} onClick={() => onChange(Math.max(1, Math.min(quantity - 1, maxQuantity)))}>
        <MinusIcon weight="regular" aria-hidden="true" className="size-6" />
      </Button>
      <span aria-live="polite" aria-atomic="true" className="min-w-8 text-center text-sm font-medium tabular-nums">{quantity}</span>
      <Button type="button" variant="ghost" size="icon" className="size-11 rounded-full transition-none" aria-label="Tăng số lượng" disabled={disabled || quantity >= maxQuantity} onClick={() => onChange(quantity + 1)}>
        <PlusIcon weight="regular" aria-hidden="true" className="size-6" />
      </Button>
    </div>
  );
}
