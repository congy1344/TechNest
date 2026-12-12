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
    <div role="group" aria-label="Số lượng" className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/70 p-1 shadow-2xs">
      <Button type="button" variant="outline" size="icon" className="size-9 rounded-full border-transparent bg-card shadow-2xs hover:bg-background" aria-label="Giảm số lượng" disabled={disabled || maxQuantity < 1 || quantity <= 1} onClick={() => onChange(Math.max(1, Math.min(quantity - 1, maxQuantity)))}>
        <MinusIcon weight="bold" aria-hidden="true" className="size-4" />
      </Button>
      <span aria-live="polite" aria-atomic="true" className="min-w-8 text-center font-mono text-sm font-semibold tabular-nums">{quantity}</span>
      <Button type="button" variant="outline" size="icon" className="size-9 rounded-full border-transparent bg-card shadow-2xs hover:bg-background" aria-label="Tăng số lượng" disabled={disabled || quantity >= maxQuantity} onClick={() => onChange(quantity + 1)}>
        <PlusIcon weight="bold" aria-hidden="true" className="size-4" />
      </Button>
    </div>
  );
}
