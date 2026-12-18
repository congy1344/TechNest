"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth/auth-provider";

export default function AccountPage() {
  const { user, status, logout } = useAuth();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    if (status === "guest") router.replace("/login?next=/account");
  }, [status, router]);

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
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-12 md:px-8 lg:py-16">
      <section aria-labelledby="account-title" className="mx-auto max-w-xl space-y-8 rounded-[18px] border border-border bg-card p-6 text-card-foreground sm:p-8">
        <h1 id="account-title" className="text-[32px] leading-[1.15] font-semibold tracking-[-0.02em]">Tài khoản</h1>
        {status === "authenticated" && user ? (
          <>
            <dl className="space-y-6 leading-relaxed">
              <div className="space-y-1">
                <dt className="text-sm text-muted-foreground">Họ và tên</dt>
                <dd className="wrap-anywhere font-medium">{user.fullName}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-sm text-muted-foreground">Email</dt>
                <dd className="wrap-anywhere">{user.email}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-sm text-muted-foreground">Vai trò</dt>
                <dd>{user.role === "ADMIN" ? "Quản trị viên" : "Khách hàng"}</dd>
              </div>
            </dl>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button nativeButton={false} render={<Link href="/account/orders" />} variant="outline" className="min-h-11 w-full rounded-full px-6 transition-none sm:w-auto">Đơn hàng của tôi</Button>
              {user.role === "ADMIN" && (
                <Button nativeButton={false} render={<Link href="/admin" />} variant="outline" className="min-h-11 w-full rounded-full px-6 transition-none sm:w-auto">Quản trị cửa hàng</Button>
              )}
              <Button type="button" disabled={pending} onClick={onLogout} aria-busy={pending} className="h-11 w-full rounded-full px-6 transition-[transform,opacity] duration-(--duration-fast) ease-(--ease-out-soft) motion-reduce:transform-none motion-reduce:transition-none sm:w-auto">
                {pending ? "Đang xử lý…" : "Đăng xuất"}
              </Button>
            </div>
          </>
        ) : (
          <div role="status" className="space-y-6">
            <p className="sr-only">{status === "guest" ? "Đang chuyển đến trang đăng nhập…" : "Đang tải tài khoản…"}</p>
            {["Họ và tên", "Email", "Vai trò"].map((label) => (
              <div key={label} aria-hidden="true" className="space-y-2">
                <div className="h-5 w-20 rounded-lg bg-muted" />
                <div className="h-6 w-48 max-w-full rounded-lg bg-muted" />
              </div>
            ))}
            <div aria-hidden="true" className="h-11 w-full rounded-full bg-muted sm:w-32" />
          </div>
        )}
      </section>
    </main>
  );
}
