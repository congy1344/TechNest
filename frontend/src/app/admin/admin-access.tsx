"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChartBarIcon, LightningIcon, PackageIcon, ReceiptIcon } from "@phosphor-icons/react";
import { useAuth } from "@/lib/auth/auth-provider";

export function AdminAccess({ children }: { children: (userId: number) => ReactNode }) {
  const { user, status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams().toString();
  const next = params ? `${pathname}?${params}` : pathname;

  useEffect(() => {
    if (status === "guest") router.replace(`/login?next=${encodeURIComponent(next)}`);
  }, [status, router, next]);

  if (status !== "authenticated") {
    return <p role="status">{status === "guest" ? "Đang chuyển đến trang đăng nhập…" : "Đang tải phiên quản trị…"}</p>;
  }

  if (user?.role !== "ADMIN") {
    return (
      <section className="space-y-4 rounded-2xl border bg-card p-6">
        <h1 className="text-2xl font-bold tracking-tight">Bạn không có quyền quản trị</h1>
        <Link href="/account" className="inline-flex min-h-11 items-center text-accent-foreground hover:underline">Về tài khoản</Link>
      </section>
    );
  }

  return (
    <>
      <nav aria-label="Quản trị" className="mb-8">
        <div className="inline-flex flex-wrap gap-1 rounded-2xl bg-secondary/85 p-1.5 ring-1 ring-border/75">
          {([
            ["/admin", "Tổng quan", ChartBarIcon],
            ["/admin/orders", "Đơn hàng", ReceiptIcon],
            ["/admin/products", "Sản phẩm", PackageIcon],
            ["/admin/flash-sales", "Flash sale", LightningIcon],
          ] as const).map(([href, label, Icon]) => {
            const active = pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "location" : undefined}
                className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-medium transition-[background-color,color,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-ring ${
                  active
                    ? "bg-card font-semibold text-foreground shadow-xs ring-1 ring-border/75"
                    : "text-muted-foreground hover:bg-card/50 hover:text-foreground"
                }`}
              >
                <Icon weight={active ? "duotone" : "regular"} aria-hidden="true" className={`size-4 ${active ? "text-accent-foreground" : ""}`} />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
      {children(user.id)}
    </>
  );
}
