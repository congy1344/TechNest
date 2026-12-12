import type { ReactNode } from "react";
import { CpuIcon, CreditCardIcon, SealCheckIcon, ShieldCheckIcon } from "@phosphor-icons/react/ssr";
import { Badge } from "@/components/ui/badge";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto grid w-full max-w-7xl flex-1 items-center gap-12 px-4 py-12 md:px-8 lg:grid-cols-2 lg:py-16">
      <div className="mx-auto w-full max-w-[420px]">{children}</div>
      <aside className="surface-bezel hidden lg:block">
        <div className="bg-tech-grid flex min-h-[540px] flex-col justify-between rounded-[22px] bg-gradient-to-br from-card via-card to-secondary/80 p-11 ring-1 ring-border/75">
          <div className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight">
            <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <CpuIcon weight="duotone" className="size-[18px]" />
            </span>
            <span>TechNest</span>
          </div>
          <div className="space-y-6">
            <p className="max-w-sm text-[40px] leading-[1.1] font-bold tracking-tight">
              Công nghệ chính hãng. Giá minh bạch.
            </p>
            <div className="flex flex-wrap gap-2">
              <Badge variant="accent" className="gap-1.5 px-3 py-1">
                <SealCheckIcon weight="duotone" aria-hidden="true" />
                Chính hãng 100%
              </Badge>
              <Badge variant="success" className="gap-1.5 px-3 py-1">
                <ShieldCheckIcon weight="duotone" aria-hidden="true" />
                Bảo hành 24 tháng
              </Badge>
              <Badge variant="secondary" className="gap-1.5 px-3 py-1">
                <CreditCardIcon weight="duotone" aria-hidden="true" />
                Trả góp 0%
              </Badge>
            </div>
          </div>
        </div>
      </aside>
    </main>
  );
}
