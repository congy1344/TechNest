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
      <nav aria-label="Quản trị" className="mb-8 flex flex-wrap gap-6 border-b border-border">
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
              className={`-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 px-1 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                active
                  ? "border-foreground font-semibold text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon weight={active ? "bold" : "regular"} aria-hidden="true" className={`size-4 ${active ? "text-[#E63900] dark:text-[#FF5526]" : ""}`} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
      {children(user.id)}
    </>
  );
}
