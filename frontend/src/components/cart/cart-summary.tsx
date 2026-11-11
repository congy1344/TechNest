"use client";

import { useId } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Button } from "../ui/button";
import { Separator } from "../ui/separator";
import type { components } from "../../lib/api/schema";
import { useAuth } from "../../lib/auth/auth-provider";
import { formatVnd } from "../../lib/format";
import { durations, easeOutSoft } from "../../lib/motion";

export function CartSubtotal({ subtotal }: { subtotal: number }) {
  const reducedMotion = useReducedMotion();
  return (
    <div className="flex items-center justify-between gap-4">
      <span>Tạm tính</span>
      <span aria-live="polite" aria-atomic="true" className="grid text-lg font-bold tabular-nums">
        <AnimatePresence initial={false}>
          <motion.span key={subtotal} className="col-start-1 row-start-1" initial={reducedMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: reducedMotion ? 1 : 0 }} transition={{ duration: reducedMotion ? 0 : durations.fast, ease: easeOutSoft }}>{formatVnd(subtotal)}</motion.span>
        </AnimatePresence>
      </span>
    </div>
  );
}

export function CartSummary({ cart }: { cart: components["schemas"]["Cart"] }) {
  const { status } = useAuth();
  const explanationId = useId();
  const explanation = cart.items.length === 0
    ? "Thêm sản phẩm vào giỏ hàng để đặt hàng."
    : cart.hasIssues ? "Vui lòng giảm số lượng hoặc xóa sản phẩm có cảnh báo trước khi đặt hàng." : null;
  return (
    <aside aria-label="Tóm tắt giỏ hàng" className="space-y-5 self-start rounded-2xl border border-border bg-card p-6 text-card-foreground lg:sticky lg:top-28">
      <h2 className="text-xl font-bold tracking-tight">Tóm tắt đơn hàng</h2>
      <CartSubtotal subtotal={cart.subtotal} />
      <p className="text-sm text-muted-foreground">Phí vận chuyển: Tính ở bước thanh toán</p>
      <Separator />
      {explanation ? (
        <Button type="button" disabled aria-describedby={explanationId} className="h-11 w-full rounded-full transition-none">Đặt hàng</Button>
      ) : (
        <Button nativeButton={false} render={<Link href={status === "guest" ? "/login?next=/checkout" : "/checkout"} />} className="h-11 w-full rounded-full transition-none">Đặt hàng</Button>
      )}
      {explanation && <p id={explanationId} className="text-sm text-muted-foreground">{explanation}</p>}
    </aside>
  );
}
