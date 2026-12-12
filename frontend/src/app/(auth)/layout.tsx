import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto grid w-full max-w-7xl flex-1 items-center gap-12 px-4 py-12 md:px-8 lg:grid-cols-2 lg:py-16">
      <div className="mx-auto w-full max-w-[400px]">{children}</div>
      <aside className="hidden min-h-[540px] flex-col justify-between rounded-[4px] border border-border bg-[#0B0B0B] p-12 text-white lg:flex">
        <div className="inline-flex items-center gap-2.5">
          <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-[3px] bg-white font-mono text-[11px] font-bold tracking-tighter text-black">
            TN
          </span>
          <span className="inline-flex items-baseline gap-1 text-sm font-bold tracking-[0.14em] uppercase">
            TechNest
            <span aria-hidden="true" className="inline-block size-1.5 rounded-[1px] bg-[#FF4D1A]" />
          </span>
        </div>
        <div className="space-y-6">
          <p className="max-w-sm text-[40px] leading-[1.06] font-bold tracking-tight">
            Công nghệ chính hãng. Giá minh bạch.
          </p>
          <div className="grid grid-cols-3 gap-4 border-t border-white/15 pt-5 font-mono text-[11px] tracking-wider text-neutral-400 uppercase">
            <span>01 · Chính hãng</span>
            <span>02 · 24T Bảo hành</span>
            <span>03 · Trả góp 0%</span>
          </div>
        </div>
      </aside>
    </main>
  );
}
