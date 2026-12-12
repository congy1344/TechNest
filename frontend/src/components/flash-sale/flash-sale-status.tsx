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
  const formatted = remaining === null ? "--:--" : formatRemaining(Math.ceil(remaining / 1000) * 1000);
  const segments = formatted.split(":");

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span aria-hidden="true" className="text-muted-foreground">{label}</span>
      {!ended && (
        <div aria-hidden="true" className="inline-flex items-center gap-1">
          {segments.map((segment, index) => (
            <span key={index} className="inline-flex items-center gap-1">
              {index > 0 && <span className="font-semibold text-muted-foreground">:</span>}
              <span className="inline-flex min-w-8 items-center justify-center rounded-md bg-[#141A16] px-2 py-1 text-xs font-bold text-white tabular-nums dark:bg-white dark:text-[#141A16]">
                {segment}
              </span>
            </span>
          ))}
        </div>
      )}
      <span className="sr-only" aria-live="polite" aria-atomic="true">{ended ? label : remaining === null ? "" : `${label} ${Math.ceil(remaining / 60_000)} phút`}</span>
    </div>
  );
}

export function FlashSaleProgress({ item }: { item: FlashSaleItem }) {
  const reducedMotion = useReducedMotion();
  const percent = soldPercent(item);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <p className="text-muted-foreground">Đã bán {item.sold}/{item.quota}</p>
        <span className="font-semibold text-[#B83227] tabular-nums dark:text-[#EF6458]">{percent}%</span>
      </div>
      <div role="progressbar" aria-label="Suất flash sale đã bán" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`Đã bán ${item.sold}/${item.quota}`} className="h-1.5 overflow-hidden rounded-full bg-secondary">
        <motion.div initial={false} animate={{ scaleX: percent / 100 }} transition={{ duration: reducedMotion ? 0 : durations.base, ease: easeOutSoft }} className="h-full origin-left rounded-full bg-[#B83227] dark:bg-[#EF6458]" />
      </div>
    </div>
  );
}
