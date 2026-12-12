"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { CpuIcon, SignOutIcon, SquaresFourIcon, UserIcon } from "@phosphor-icons/react";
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
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex min-h-[68px] max-w-7xl flex-wrap items-center justify-between gap-x-2 px-4 py-2.5 md:gap-x-4 md:px-8">
        <div className="flex items-center gap-5">
          <Link
            href="/"
            className="group inline-flex min-h-11 items-center gap-2.5 rounded-xl pr-1 text-lg font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            <span
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-b from-neutral-800 to-neutral-950 text-white shadow-[0_2px_6px_rgba(9,10,13,0.22),inset_0_1px_0_rgba(255,255,255,0.2)] transition-transform duration-200 ease-(--ease-spring) group-hover:scale-105 dark:from-white dark:to-neutral-200 dark:text-neutral-950"
            >
              <CpuIcon weight="duotone" className="size-[18px]" />
            </span>
            <span>TechNest</span>
          </Link>
          <div className="hidden items-center gap-1 lg:flex">
            <Link
              href="/products"
              className="inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              Sản phẩm
            </Link>
            {status === "authenticated" && user?.role === "ADMIN" && (
              <Link
                href="/admin"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent/70 px-3.5 text-sm font-medium text-accent-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                <SquaresFourIcon weight="duotone" aria-hidden="true" className="size-4" />
                Quản trị
              </Link>
            )}
          </div>
        </div>
        <SearchBox />
        <div className="ml-auto flex min-w-0 shrink-0 items-center gap-2">
          <CartButton />
          <ThemeToggle />
          <nav aria-label="Tài khoản" className="flex h-11 min-w-0 items-center justify-end gap-2 sm:max-w-80">
            {status === "loading" ? (
              <div role="status" className="flex h-10 w-10 items-center gap-2 sm:w-52">
                <span className="sr-only">Đang tải tài khoản…</span>
                <span aria-hidden="true" className="h-8 min-w-0 flex-1 rounded-full bg-muted" />
                <span aria-hidden="true" className="h-10 w-10 rounded-full bg-muted sm:w-24" />
              </div>
            ) : status === "authenticated" && user ? (
              <>
                <Link
                  href="/account"
                  aria-label={user.fullName}
                  className="inline-flex h-10 min-w-10 items-center justify-center gap-2 rounded-full border border-border/80 bg-card/90 px-2.5 text-sm font-medium text-foreground shadow-2xs transition-colors hover:border-foreground/20 hover:bg-secondary/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-w-0 sm:px-3.5"
                >
                  <UserIcon weight="duotone" aria-hidden="true" className="size-4 shrink-0 text-accent-foreground" />
                  <span className="hidden sm:block sm:max-w-40 sm:truncate">{user.fullName}</span>
                </Link>
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={onLogout}
                  aria-label="Đăng xuất"
                  className="hidden h-10 rounded-full px-3.5 sm:inline-flex"
                  aria-busy={pending}
                >
                  <SignOutIcon weight="duotone" aria-hidden="true" className="size-4 text-muted-foreground" />
                  <span>{pending ? "Đang xử lý…" : "Đăng xuất"}</span>
                </Button>
              </>
            ) : (
              <Link
                href="/login"
                className="inline-flex h-10 min-w-10 items-center justify-center gap-2 rounded-full border border-border/80 bg-card px-4 text-sm font-semibold text-foreground shadow-2xs transition-[background-color,border-color,transform] duration-200 ease-(--ease-spring) hover:border-foreground/20 hover:bg-secondary active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:px-5"
              >
                <UserIcon weight="duotone" aria-hidden="true" className="size-4 text-accent-foreground" />
                <span>Đăng nhập</span>
              </Link>
            )}
          </nav>
        </div>
      </div>
    </header>
  );
}
