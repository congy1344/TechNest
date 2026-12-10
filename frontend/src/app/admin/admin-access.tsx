"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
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
      <nav aria-label="Quản trị" className="mb-7 flex flex-wrap gap-2 border-b pb-3 text-sm font-medium">
        {([["/admin", "Tổng quan"], ["/admin/orders", "Đơn hàng"], ["/admin/products", "Sản phẩm"], ["/admin/flash-sales", "Flash sale"]] as const).map(([href, label]) => {
          const active = pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
          return <Link key={href} href={href} aria-current={active ? "location" : undefined} className={`inline-flex min-h-11 items-center rounded-full px-4 focus-visible:outline-2 focus-visible:outline-ring ${active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted"}`}>{label}</Link>;
        })}
      </nav>
      {children(user.id)}
    </>
  );
}
