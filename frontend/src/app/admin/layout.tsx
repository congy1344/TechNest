import { Suspense, type ReactNode } from "react";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 md:px-8 md:py-12">
      <Suspense fallback={<p role="status">Đang tải trang quản trị…</p>}>
        {children}
      </Suspense>
    </main>
  );
}
