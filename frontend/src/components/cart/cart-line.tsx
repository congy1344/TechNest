"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { TrashIcon } from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { QuantityStepper } from "@/components/cart/quantity-stepper";
import { Button } from "@/components/ui/button";
import type { components } from "@/lib/api/schema";
import { useCart } from "@/lib/cart/cart-provider";
import { formatVnd } from "@/lib/format";
import { durations, easeOutSoft } from "@/lib/motion";

type CartItem = components["schemas"]["CartItem"];

export function CartLines({ items, onNavigate, toasterId }: { items: CartItem[]; onNavigate?: () => void; toasterId?: string }) {
  const reducedMotion = useReducedMotion();
  return (
    <ul aria-label="Sản phẩm trong giỏ" className="space-y-4">
      <AnimatePresence initial={false}>
        {items.map((item) => (
          <motion.li key={item.variantId} layout={reducedMotion ? false : "position"} initial={reducedMotion ? false : { opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={reducedMotion ? { opacity: 1 } : { opacity: 0, x: 20 }} transition={{ duration: reducedMotion ? 0 : durations.base, ease: easeOutSoft }}>
            <CartLine item={item} onNavigate={onNavigate} toasterId={toasterId} />
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

export function CartLine({ item, onNavigate, toasterId }: { item: CartItem; onNavigate?: () => void; toasterId?: string }) {
  const { setQuantity, remove } = useCart();
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const href = `/products/${encodeURIComponent(item.productSlug)}?variant=${encodeURIComponent(item.sku)}`;

  async function update(quantity: number) {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    try {
      await setQuantity(item.variantId, quantity);
    } catch {
      // The cart provider reports mutation errors and restores the previous cart.
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  async function removeLine() {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    try {
      await remove(item.variantId);
      toast(`Đã xóa ${item.productName}`, {
        toasterId,
        classNames: { actionButton: "min-h-11 min-w-11" },
        action: {
          label: "Hoàn tác",
          onClick: () => { void setQuantity(item.variantId, item.quantity).catch(() => {}); },
        },
      });
    } catch {
      // The cart provider reports mutation errors and restores the previous cart.
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <article aria-label={`${item.productName}, ${item.variantName}`} aria-busy={pending} className="flex gap-3 rounded-xl border border-border bg-card p-4 text-card-foreground">
      <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-white p-1.5 ring-1 ring-border/60">
        {item.thumbnailUrl && <Image src={item.thumbnailUrl} alt="" fill sizes="64px" className="object-contain p-1" />}
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <Link href={href} onClick={onNavigate} className="inline-flex min-h-11 items-center font-medium wrap-anywhere hover:underline focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{item.productName}</Link>
            <p className="text-sm wrap-anywhere text-muted-foreground">{item.variantName}</p>
            <p className="text-sm font-bold tabular-nums">{formatVnd(item.price)}</p>
          </div>
          <Button type="button" variant="ghost" size="icon" className="size-10 shrink-0 rounded-lg" aria-label={`Xóa ${item.productName}`} disabled={pending} onClick={() => { void removeLine(); }}>
            <TrashIcon weight="regular" aria-hidden="true" className="size-5" />
          </Button>
        </div>
        {item.issue && <p role="status" className="text-sm text-destructive">{item.issue === "OUT_OF_STOCK" ? "Sản phẩm đã hết hàng" : `Chỉ còn ${item.stock} sản phẩm, vui lòng giảm số lượng`}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <QuantityStepper quantity={item.quantity} maxQuantity={item.maxQuantity} disabled={pending || item.stock === 0} onChange={(quantity) => { void update(quantity); }} />
          <p className="text-sm font-bold tabular-nums"><span className="sr-only">Thành tiền: </span>{formatVnd(item.price * item.quantity)}</p>
        </div>
      </div>
    </article>
  );
}
