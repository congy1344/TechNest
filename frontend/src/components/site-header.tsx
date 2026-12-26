"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { SignOutIcon, UserIcon } from "@phosphor-icons/react";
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
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 apple-frosted">
      <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center justify-between gap-x-3 px-4 py-2 md:gap-x-5 md:px-8">
        <div className="flex items-center gap-7">
          <Link
            href="/"
            className="inline-flex min-h-9 items-center text-[17px] font-semibold tracking-[-0.025em] text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            TechNest
          </Link>
          <div className="hidden items-center gap-6 text-[13px] font-normal lg:flex">
            <Link
              href="/products"
              className="text-ink-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              Sản phẩm
            </Link>
            <Link
              href="/products?category=laptop"
              className="text-ink-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              Laptop
            </Link>
            <Link
              href="/products?category=dien-thoai"
              className="text-ink-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              Điện thoại
            </Link>
            <Link
              href="/products?category=tai-nghe"
              className="text-ink-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              Tai nghe
            </Link>
            {status === "authenticated" && user?.role === "ADMIN" && (
              <Link
                href="/admin"
                className="font-medium text-link hover:underline focus-visible:outline-2 focus-visible:outline-ring"
              >
                Quản trị
              </Link>
            )}
          </div>
        </div>
        <SearchBox />
        <div className="ml-auto flex min-w-0 shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("technest:open-command"))}
            aria-label="Mở bảng lệnh tìm nhanh"
            className="hidden h-8 cursor-pointer items-center rounded-full border border-border bg-card/80 px-3 font-mono text-[11px] text-muted-foreground transition-[background-color,border-color,color,transform] duration-150 ease-(--ease-out-expo) hover:border-input hover:text-foreground active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring xl:inline-flex"
          >
            <span>⌘K</span>
          </button>
          <CartButton />
          <ThemeToggle />
          <nav aria-label="Tài khoản" className="flex h-10 min-w-0 items-center justify-end gap-2 sm:max-w-80">
            {status === "loading" ? (
              <div role="status" className="flex h-9 w-9 items-center gap-2 sm:w-48">
                <span className="sr-only">Đang tải tài khoản…</span>
                <span aria-hidden="true" className="h-8 min-w-0 flex-1 rounded-full bg-muted" />
                <span aria-hidden="true" className="h-8 w-8 rounded-full bg-muted sm:w-20" />
              </div>
            ) : status === "authenticated" && user ? (
              <>
                <Link
                  href="/account"
                  aria-label={user.fullName}
                  className="inline-flex h-8 min-w-8 items-center justify-center gap-2 rounded-full border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-[background-color,border-color,color,transform] duration-150 ease-(--ease-out-expo) hover:bg-secondary active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-w-0 sm:px-3"
                >
                  <UserIcon weight="regular" aria-hidden="true" className="size-3.5 shrink-0 text-link" />
                  <span className="hidden sm:block sm:max-w-44 sm:truncate">{user.fullName}</span>
                </Link>
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={onLogout}
                  aria-label="Đăng xuất"
                  className="hidden h-8 rounded-full px-3 text-xs sm:inline-flex"
                  aria-busy={pending}
                >
                  <SignOutIcon weight="regular" aria-hidden="true" className="size-4" />
                  <span>{pending ? "Đang xử lý…" : "Đăng xuất"}</span>
                </Button>
              </>
            ) : (
              <Link
                href="/login"
                className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground transition-[background-color,transform] duration-150 ease-(--ease-out-expo) hover:bg-primary-hover active:scale-[0.97] active:bg-primary-press focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
              >
                Đăng nhập
              </Link>
            )}
          </nav>
        </div>
      </div>
    </header>
  );
}
