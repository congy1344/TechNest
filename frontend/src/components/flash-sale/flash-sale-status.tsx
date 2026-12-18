"use client";

import { motion, useReducedMotion } from "motion/react";
import { soldPercent, type FlashSaleItem } from "@/lib/flash-sale/use-flash-sales";
import { formatRemaining } from "@/lib/orders/countdown";
import { durations, easeOutSoft } from "@/lib/motion";

export function FlashSaleCountdown({
  remaining,
  upcoming,
  ended,
  tone = "default",
}: {
  remaining: number | null;
  upcoming: boolean;
  ended: boolean;
  tone?: "default" | "dark";
}) {
  const label = ended ? "Flash sale đã kết thúc" : upcoming ? "Bắt đầu sau" : "Kết thúc sau";
  const formatted = remaining === null ? "--:--" : formatRemaining(Math.ceil(remaining / 1000) * 1000);
  const segments = formatted.split(":");
  const mutedClass = tone === "dark" ? "text-[#A1A1A6]" : "text-muted-foreground";
  const cellClass = tone === "dark"
    ? "bg-white/14 text-white"
    : "bg-surface-tile-dark text-white dark:bg-secondary dark:text-foreground";

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span aria-hidden="true" className={mutedClass}>{label}</span>
      {!ended && (
        <div aria-hidden="true" className="inline-flex items-center gap-1">
          {segments.map((segment, index) => (
            <span key={index} className="inline-flex items-center gap-1">
              {index > 0 && <span className={`font-medium ${mutedClass}`}>:</span>}
              <span className={`tnum inline-flex min-w-8 items-center justify-center rounded-[8px] px-2 py-1 text-xs font-medium ${cellClass}`}>
                {segment}
              </span>
            </span>
          ))}
        </div>
      )}
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {ended ? label : remaining === null ? "" : `${label} ${Math.ceil(remaining / 60_000)} phút`}
      </span>
    </div>
  );
}

export function FlashSaleProgress({
  item,
  tone = "default",
}: {
  item: FlashSaleItem;
  tone?: "default" | "dark";
}) {
  const reducedMotion = useReducedMotion();
  const percent = soldPercent(item);
  const labelClass = tone === "dark" ? "text-[#A1A1A6]" : "text-muted-foreground";
  const trackClass = tone === "dark" ? "bg-white/15" : "bg-secondary";
  const barClass = tone === "dark" ? "bg-ruby-bright" : "bg-ruby";
  const percentClass = tone === "dark" ? "text-ruby-bright" : "text-ruby";

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <p className={labelClass}>Đã bán {item.sold}/{item.quota}</p>
        <span className={`tnum font-medium ${percentClass}`}>{percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-label="Suất flash sale đã bán"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`Đã bán ${item.sold}/${item.quota}`}
        className={`h-1.5 overflow-hidden rounded-full ${trackClass}`}
      >
        <motion.div
          initial={false}
          animate={{ scaleX: percent / 100 }}
          transition={{ duration: reducedMotion ? 0 : durations.base, ease: easeOutSoft }}
          className={`h-full origin-left rounded-full ${barClass}`}
        />
      </div>
    </div>
  );
}
