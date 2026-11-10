import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto grid w-full max-w-7xl flex-1 items-center gap-16 px-4 py-12 md:px-8 lg:grid-cols-2 lg:py-16">
      <div className="mx-auto w-full max-w-[400px]">{children}</div>
      <aside className="hidden min-h-[560px] flex-col justify-between rounded-2xl bg-muted p-12 lg:flex">
        <span className="text-sm font-medium text-muted-foreground">TechNest</span>
        <p className="max-w-sm text-[40px] leading-[1.1] font-bold tracking-tight">
          Công nghệ chính hãng. Giá minh bạch.
        </p>
      </aside>
    </main>
  );
}
