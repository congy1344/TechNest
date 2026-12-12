import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto grid w-full max-w-7xl flex-1 items-center gap-12 px-4 py-12 md:px-8 lg:grid-cols-2 lg:py-16">
      <div className="mx-auto w-full max-w-[400px]">{children}</div>
      <aside className="hidden min-h-[540px] flex-col justify-between rounded-2xl border border-primary/20 bg-[#163024] p-12 text-[#F4F5F2] lg:flex">
        <span className="text-lg font-bold tracking-tight text-white">TechNest</span>
        <div className="space-y-6">
          <p className="max-w-sm text-[38px] leading-[1.1] font-bold tracking-tight text-white">
            Công nghệ chính hãng. Giá minh bạch.
          </p>
          <div className="grid grid-cols-3 gap-4 border-t border-white/15 pt-5 text-xs font-medium text-[#C5D6CC]">
            <span>Chính hãng</span>
            <span>Bảo hành 24 tháng</span>
            <span>Trả góp 0%</span>
          </div>
        </div>
      </aside>
    </main>
  );
}
