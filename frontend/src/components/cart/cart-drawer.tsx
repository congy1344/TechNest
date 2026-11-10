"use client";

import Link from "next/link";
import { Dialog } from "@base-ui/react/dialog";
import { HandbagIcon, XIcon } from "@phosphor-icons/react";
import { useReducedMotion } from "motion/react";
import { CartLines } from "@/components/cart/cart-line";
import { CartSubtotal } from "@/components/cart/cart-summary";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/sonner";
import { useCart } from "@/lib/cart/cart-provider";
import { durations, easeOutSoft } from "@/lib/motion";

export function CartEmptyState({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex min-h-72 flex-col items-center justify-center gap-5 px-4 py-10 text-center">
      <HandbagIcon weight="duotone" aria-hidden="true" className="size-12 text-muted-foreground" />
      <p className="text-xl font-bold tracking-tight">Giỏ hàng đang trống</p>
      <Button nativeButton={false} render={<Link href="/products" onClick={onNavigate} />} className="min-h-11 rounded-full px-6 transition-none">Tiếp tục mua sắm</Button>
    </div>
  );
}

export function CartSkeleton() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Đang tải giỏ hàng…</span>
      {[0, 1, 2].map((line) => (
        <div key={line} aria-hidden="true" className="flex gap-3 rounded-2xl border border-border p-4">
          <Skeleton className="size-16 shrink-0 animate-none rounded-lg" />
          <div className="min-w-0 flex-1 space-y-3">
            <Skeleton className="h-6 w-3/4 animate-none" />
            <Skeleton className="h-5 w-1/2 animate-none" />
            <Skeleton className="h-5 w-24 animate-none" />
            <Skeleton className="h-11 w-32 animate-none rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CartDrawer() {
  const { cart, count, isLoading, drawerOpen, setDrawerOpen } = useCart();
  const reducedMotion = useReducedMotion();
  const transitionStyle = {
    transitionDuration: `${reducedMotion ? 0 : durations.slow}s`,
    transitionTimingFunction: `cubic-bezier(${easeOutSoft.join(",")})`,
  };
  const close = () => setDrawerOpen(false);

  return (
    <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop style={transitionStyle} className="fixed inset-0 z-50 bg-foreground/10 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-xs" />
        <Dialog.Popup data-slot="sheet-content" data-side="right" style={transitionStyle} className="fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col gap-4 border-l border-border bg-popover text-popover-foreground shadow-lg transition-[transform,opacity] data-ending-style:translate-x-full data-ending-style:opacity-0 data-starting-style:translate-x-full data-starting-style:opacity-0 sm:max-w-lg">
          <SheetHeader className="border-b border-border pr-16">
            <SheetTitle className="text-xl font-bold tracking-tight">Giỏ hàng ({count})</SheetTitle>
            <SheetDescription className="sr-only">Xem và chỉnh sửa sản phẩm trong giỏ hàng.</SheetDescription>
          </SheetHeader>
          <SheetClose render={<Button type="button" variant="ghost" size="icon" className="absolute top-2 right-3 size-11 rounded-full transition-none" />} aria-label="Đóng giỏ hàng">
            <XIcon weight="regular" aria-hidden="true" className="size-6" />
          </SheetClose>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
            {isLoading ? <CartSkeleton /> : !cart ? <p role="status" className="py-8 text-center text-muted-foreground">Không thể tải giỏ hàng. Vui lòng thử lại sau.</p> : <>
              <CartLines items={cart.items} onNavigate={close} toasterId="cart-drawer" />
              {cart.items.length === 0 && <CartEmptyState onNavigate={close} />}
            </>}
          </div>
          <SheetFooter className="border-t border-border">
            {cart && !isLoading && <CartSubtotal subtotal={cart.subtotal} />}
            <Button nativeButton={false} render={<Link href="/cart" onClick={close} />} className="h-11 w-full rounded-full transition-none">Xem giỏ hàng</Button>
          </SheetFooter>
          <Toaster id="cart-drawer" containerAriaLabel="Thông báo giỏ hàng" />
        </Dialog.Popup>
      </Dialog.Portal>
    </Sheet>
  );
}
