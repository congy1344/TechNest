"use client";

import { motion, useReducedMotion } from "motion/react";
import { soldPercent, type FlashSaleItem } from "@/lib/flash-sale/use-flash-sales";
import { formatRemaining } from "@/lib/orders/countdown";
import { durations, easeOutSoft } from "@/lib/motion";

export function FlashSaleCountdown({ remaining, upcoming, ended }: {
  remaining: number | null;
  upcoming: boolean;
  ended: boolean;
}) {
  const label = ended ? "Flash sale đã kết thúc" : upcoming ? "Bắt đầu sau" : "Kết thúc sau";
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span aria-hidden="true" className="text-muted-foreground">{label}</span>
      {!ended && <span aria-hidden="true" className="rounded-lg bg-primary px-3 py-2 font-bold tabular-nums text-primary-foreground">{remaining === null ? "--:--" : formatRemaining(Math.ceil(remaining / 1000) * 1000)}</span>}
      <span className="sr-only" aria-live="polite" aria-atomic="true">{ended ? label : remaining === null ? "" : `${label} ${Math.ceil(remaining / 60_000)} phút`}</span>
    </div>
  );
}

export function FlashSaleProgress({ item }: { item: FlashSaleItem }) {
  const reducedMotion = useReducedMotion();
  const percent = soldPercent(item);
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">Đã bán {item.sold}/{item.quota}</p>
      <div role="progressbar" aria-label="Suất flash sale đã bán" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`Đã bán ${item.sold}/${item.quota}`} className="h-2 overflow-hidden rounded-full bg-muted">
        <motion.div initial={false} animate={{ scaleX: percent / 100 }} transition={{ duration: reducedMotion ? 0 : durations.base, ease: easeOutSoft }} className="h-full origin-left rounded-full bg-destructive" />
      </div>
    </div>
  );
}
