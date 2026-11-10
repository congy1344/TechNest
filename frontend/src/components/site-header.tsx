"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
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
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-4 md:px-8">
        <Link href="/" className="inline-flex min-h-11 items-center text-xl font-bold tracking-tight focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          TechNest
        </Link>
        <nav aria-label="Tài khoản" className="flex h-11 w-48 shrink-0 items-center justify-end gap-2 sm:w-80">
          {status === "loading" ? (
            <div role="status" className="flex h-11 w-full items-center gap-2">
              <span className="sr-only">Đang tải tài khoản…</span>
              <span aria-hidden="true" className="h-6 min-w-0 flex-1 rounded-full bg-muted" />
              <span aria-hidden="true" className="h-11 w-24 rounded-full bg-muted" />
            </div>
          ) : status === "authenticated" && user ? (
            <>
              <Link href="/account" className="flex h-11 min-w-0 flex-1 items-center justify-end text-sm text-accent-foreground underline-offset-4 hover:underline focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
                <span className="truncate">{user.fullName}</span>
              </Link>
              <Button type="button" variant="outline" disabled={pending} onClick={onLogout} className="h-11 w-24 rounded-full transition-[transform,opacity] duration-(--duration-fast) ease-(--ease-out-soft) motion-reduce:transform-none motion-reduce:transition-none" aria-busy={pending}>
                {pending ? "Đang xử lý…" : "Đăng xuất"}
              </Button>
            </>
          ) : (
            <Link href="/login" className="inline-flex h-11 min-w-11 items-center justify-center rounded-full px-5 text-sm font-medium text-accent-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
              Đăng nhập
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
