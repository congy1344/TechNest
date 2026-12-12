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
    <div role="group" aria-label="Số lượng" className="inline-flex items-center divide-x divide-border overflow-hidden rounded-[4px] border border-border bg-background">
      <Button type="button" variant="ghost" size="icon" className="size-9 rounded-none" aria-label="Giảm số lượng" disabled={disabled || maxQuantity < 1 || quantity <= 1} onClick={() => onChange(Math.max(1, Math.min(quantity - 1, maxQuantity)))}>
        <MinusIcon weight="bold" aria-hidden="true" className="size-3.5" />
      </Button>
      <span aria-live="polite" aria-atomic="true" className="inline-flex h-9 min-w-10 items-center justify-center px-2 font-mono text-sm font-semibold tabular-nums">{quantity}</span>
      <Button type="button" variant="ghost" size="icon" className="size-9 rounded-none" aria-label="Tăng số lượng" disabled={disabled || quantity >= maxQuantity} onClick={() => onChange(quantity + 1)}>
        <PlusIcon weight="bold" aria-hidden="true" className="size-3.5" />
      </Button>
    </div>
  );
}
