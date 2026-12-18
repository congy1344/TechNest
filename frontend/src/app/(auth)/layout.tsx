import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto grid w-full max-w-7xl flex-1 items-center gap-12 px-4 py-12 md:px-8 lg:grid-cols-2 lg:py-16">
      <div className="mx-auto w-full max-w-[400px]">{children}</div>
      <aside className="relative hidden min-h-[540px] flex-col justify-between overflow-hidden rounded-[18px] bg-surface-black p-12 text-white lg:flex">
        <span className="text-[19px] font-semibold tracking-[-0.025em] text-white">
          TechNest
        </span>
        <div className="space-y-6">
          <p className="max-w-sm text-[36px] leading-[1.12] font-semibold tracking-[-0.02em] text-white">
            Công nghệ chính hãng. Giá minh bạch.
          </p>
          <div className="grid grid-cols-3 gap-4 border-t border-white/15 pt-5 text-xs text-[#A1A1A6]">
            <span>Chính hãng 100%</span>
            <span>Bảo hành 24 tháng</span>
            <span>Trả góp 0%</span>
          </div>
        </div>
      </aside>
    </main>
  );
}
