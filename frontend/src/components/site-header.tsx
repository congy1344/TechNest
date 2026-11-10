"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { UserIcon } from "@phosphor-icons/react";
import { CartButton } from "@/components/cart/cart-button";
import { SearchBox } from "@/components/search/search-box";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth/auth-provider";

export function SiteHeader() {
  const { user, status, logout } = useAuth();
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);

  async function onLogout() {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    try {
      await logout();
    } catch {
      toast.error("Đã đăng xuất trên thiết bị. Không thể kết nối máy chủ, vui lòng thử lại sau.");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur">
      <div className="mx-auto flex min-h-20 max-w-7xl flex-wrap items-center justify-between gap-x-2 px-4 py-4 md:gap-x-4 md:px-8">
        <Link href="/" className="inline-flex min-h-11 items-center text-xl font-bold tracking-tight focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          TechNest
        </Link>
        <SearchBox />
        <div className="ml-auto flex min-w-0 shrink-0 items-center gap-2">
          <CartButton />
          <ThemeToggle />
          <nav aria-label="Tài khoản" className="flex h-11 min-w-0 items-center justify-end gap-2 sm:max-w-56">
            {status === "loading" ? (
              <div role="status" className="flex h-11 w-11 items-center gap-2 sm:w-56">
                <span className="sr-only">Đang tải tài khoản…</span>
                <span aria-hidden="true" className="h-6 min-w-0 flex-1 rounded-full bg-muted" />
                <span aria-hidden="true" className="h-11 w-11 rounded-full bg-muted sm:w-24" />
              </div>
            ) : status === "authenticated" && user ? (
              <>
                <Link href="/account" aria-label={user.fullName} className="flex h-11 min-w-11 flex-1 items-center justify-center text-sm text-accent-foreground underline-offset-4 hover:underline focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:min-w-0 sm:justify-end">
                  <UserIcon weight="regular" aria-hidden="true" className="size-4 sm:hidden" />
                  <span className="hidden sm:block sm:truncate">{user.fullName}</span>
                </Link>
                <Button type="button" variant="outline" disabled={pending} onClick={onLogout} aria-label="Đăng xuất" className="hidden h-11 rounded-full transition-[transform,opacity] duration-(--duration-fast) ease-(--ease-out-soft) motion-reduce:transform-none motion-reduce:transition-none sm:inline-flex sm:w-24" aria-busy={pending}>
                  {pending ? "Đang xử lý…" : "Đăng xuất"}
                </Button>
              </>
            ) : (
              <Link href="/login" className="inline-flex h-11 min-w-11 items-center justify-center rounded-full px-2 text-sm font-medium text-accent-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:px-5">
                Đăng nhập
              </Link>
            )}
          </nav>
        </div>
      </div>
    </header>
  );
}
