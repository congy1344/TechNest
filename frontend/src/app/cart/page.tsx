"use client";

import Link from "next/link";
import { CartEmptyState, CartSkeleton } from "@/components/cart/cart-drawer";
import { CartLines } from "@/components/cart/cart-line";
import { CartSummary } from "@/components/cart/cart-summary";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth/auth-provider";
import { useCart } from "@/lib/cart/cart-provider";

export default function CartPage() {
  const { cart, isLoading } = useCart();
  const { status } = useAuth();

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-12 md:px-8 lg:py-16">
      <h1 className="text-[32px] leading-tight font-bold tracking-tight md:text-[40px]">Giỏ hàng</h1>
      {status === "guest" && <p className="text-sm text-muted-foreground"><Link href="/login?next=/cart" className="inline-flex min-h-11 items-center text-accent-foreground underline underline-offset-4 focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Đăng nhập để lưu giỏ hàng trên mọi thiết bị</Link></p>}
      {isLoading ? (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <CartSkeleton />
          <div aria-hidden="true" className="space-y-5 self-start rounded-2xl border border-border p-6">
            <Skeleton className="h-7 w-3/4 animate-none" />
            <Skeleton className="h-7 w-full animate-none" />
            <Skeleton className="h-10 w-full animate-none" />
            <Skeleton className="h-11 w-full animate-none rounded-full" />
          </div>
        </div>
      ) : !cart ? <p role="status" className="text-muted-foreground">Không thể tải giỏ hàng. Vui lòng thử lại sau.</p> : (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div>
            <CartLines items={cart.items} />
            {cart.items.length === 0 && <CartEmptyState />}
          </div>
          <CartSummary cart={cart} />
        </div>
      )}
    </main>
  );
}
