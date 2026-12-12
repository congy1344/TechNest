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
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span aria-hidden="true" className="font-mono font-medium tracking-wider text-muted-foreground uppercase">{label}</span>
      {!ended && (
        <div aria-hidden="true" className="inline-flex items-center gap-1">
          {segments.map((segment, index) => (
            <span key={index} className="inline-flex items-center gap-1">
              {index > 0 && <span className="font-mono font-bold text-muted-foreground">:</span>}
              <span className="inline-flex min-w-8 items-center justify-center rounded-[3px] bg-foreground px-2 py-1 font-mono text-xs font-bold text-background tabular-nums">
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
      <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
        <p className="text-muted-foreground">Đã bán {item.sold}/{item.quota}</p>
        <span className="font-bold text-[#E63900] tabular-nums dark:text-[#FF5526]">{percent}%</span>
      </div>
      <div role="progressbar" aria-label="Suất flash sale đã bán" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`Đã bán ${item.sold}/${item.quota}`} className="h-1.5 overflow-hidden rounded-[2px] bg-secondary">
        <motion.div initial={false} animate={{ scaleX: percent / 100 }} transition={{ duration: reducedMotion ? 0 : durations.base, ease: easeOutSoft }} className="h-full origin-left bg-[#E63900] dark:bg-[#FF5526]" />
      </div>
    </div>
  );
}
