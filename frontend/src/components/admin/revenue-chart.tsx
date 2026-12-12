"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import type { components } from "@/lib/api/schema";
import { bucketLabel } from "@/lib/dashboard/filters";
import { formatVnd } from "@/lib/format";

type RevenuePoint = components["schemas"]["RevenuePoint"];

export function RevenueChart({ series, monthly }: { series: RevenuePoint[]; monthly: boolean }) {
  const [active, setActive] = useState(series.length - 1);
  const bars = useRef<(HTMLButtonElement | null)[]>([]);
  const point = series[active];
  const maxRevenue = Math.max(0, ...series.map((bucket) => Number(bucket.revenue)));
  const labelInterval = monthly ? 1 : Math.ceil(series.length / 7);

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let target: number;
    switch (event.key) {
      case "ArrowLeft": target = Math.max(0, index - 1); break;
      case "ArrowRight": target = Math.min(series.length - 1, index + 1); break;
      case "Home": target = 0; break;
      case "End": target = series.length - 1; break;
      default: return;
    }
    event.preventDefault();
    bars.current[target]?.focus();
  }

  return (
    <section aria-labelledby="dashboard-revenue-title" className="surface-card min-w-0 space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id="dashboard-revenue-title" className="text-lg font-bold tracking-tight">Doanh thu theo {monthly ? "tháng" : "ngày"}</h2>
          <p id="dashboard-revenue-keys" className="text-xs text-muted-foreground">Dùng phím mũi tên hoặc bấm cột để xem chi tiết từng {monthly ? "tháng" : "ngày"}.</p>
        </div>
        {point && (
          <p aria-live="polite" className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-full border border-border/80 bg-secondary/80 px-3.5 py-1.5 text-sm font-mono tabular-nums">
            <CalendarBlankIcon weight="duotone" aria-hidden="true" className="size-4 text-accent-foreground" />
            <time dateTime={point.date} className="text-muted-foreground">{bucketLabel(point.date, monthly)}</time>
            <strong className="text-foreground">{formatVnd(BigInt(point.revenue))}</strong>
          </p>
        )}
      </div>
      {maxRevenue === 0 && <p className="text-sm text-muted-foreground">Chưa ghi nhận doanh thu trong kỳ.</p>}
      <div className="overflow-x-auto pb-2">
        <div role="group" aria-label="Các cột doanh thu" aria-describedby="dashboard-revenue-keys" className="relative grid min-w-full gap-1.5 pt-2"
          style={{ gridTemplateColumns: `repeat(${series.length}, minmax(${monthly || series.length <= 7 ? "3.5rem" : "1.35rem"}, 1fr))` }}>
          {series.map((bucket, index) => {
            const height = maxRevenue ? (Number(bucket.revenue) / maxRevenue) * 100 : 0;
            const selected = index === active;
            return (
              <div key={bucket.date} className="min-w-0 text-center">
                <button type="button" ref={(element) => { bars.current[index] = element; }}
                  tabIndex={selected ? 0 : -1} aria-pressed={selected}
                  aria-label={`${bucketLabel(bucket.date, monthly)} · ${formatVnd(BigInt(bucket.revenue))}`}
                  onFocus={() => setActive(index)} onClick={() => setActive(index)} onKeyDown={(event) => move(event, index)}
                  className={`relative flex h-44 w-full cursor-pointer items-end justify-center rounded-xl border-b border-border/80 px-0.5 pb-px transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:h-52 ${selected ? "bg-accent/45" : "hover:bg-secondary/70"}`}>
                  <span aria-hidden="true" className={`block w-full max-w-12 rounded-t-lg transition-[opacity,filter] ${selected ? "bg-gradient-to-t from-blue-700 to-blue-500 shadow-[0_-2px_10px_rgba(37,99,235,0.3)] dark:from-blue-500 dark:to-blue-400" : "bg-accent-foreground/35 hover:bg-accent-foreground/55"}`}
                    style={{ height: height ? `${height}%` : "3px" }} />
                </button>
                <div aria-hidden="true" className="h-6 pt-2 font-mono text-[11px] leading-none whitespace-nowrap text-muted-foreground tabular-nums">
                  {index % labelInterval === 0 ? bucketLabel(bucket.date, monthly, true) : ""}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
