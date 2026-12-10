"use client";

import { useRef, useState, type KeyboardEvent } from "react";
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
    <section aria-labelledby="dashboard-revenue-title" className="min-w-0 space-y-4 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id="dashboard-revenue-title" className="text-xl font-bold tracking-tight">Doanh thu theo {monthly ? "tháng" : "ngày"}</h2>
          <p id="dashboard-revenue-keys" className="text-sm text-muted-foreground">Dùng phím mũi tên để xem từng {monthly ? "tháng" : "ngày"}.</p>
        </div>
        {point && (
          <p aria-live="polite" className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg bg-muted px-3 py-2 text-sm tabular-nums">
            <time dateTime={point.date} className="text-muted-foreground">{bucketLabel(point.date, monthly)}</time>
            <strong>{formatVnd(BigInt(point.revenue))}</strong>
          </p>
        )}
      </div>
      {maxRevenue === 0 && <p className="text-sm text-muted-foreground">Chưa ghi nhận doanh thu trong kỳ.</p>}
      <div className="overflow-x-auto pb-2">
        <div role="group" aria-label="Các cột doanh thu" aria-describedby="dashboard-revenue-keys" className="grid min-w-full gap-1"
          style={{ gridTemplateColumns: `repeat(${series.length}, minmax(${monthly || series.length <= 7 ? "3.5rem" : "1.25rem"}, 1fr))` }}>
          {series.map((bucket, index) => {
            const height = maxRevenue ? (Number(bucket.revenue) / maxRevenue) * 100 : 0;
            const selected = index === active;
            return (
              <div key={bucket.date} className="min-w-0 text-center">
                <button type="button" ref={(element) => { bars.current[index] = element; }}
                  tabIndex={selected ? 0 : -1} aria-pressed={selected}
                  aria-label={`${bucketLabel(bucket.date, monthly)} · ${formatVnd(BigInt(bucket.revenue))}`}
                  onFocus={() => setActive(index)} onClick={() => setActive(index)} onKeyDown={(event) => move(event, index)}
                  className="relative flex h-44 w-full items-end justify-center rounded-lg border-b border-border px-0.5 pb-px outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:h-52">
                  <span aria-hidden="true" className={`block w-full max-w-14 rounded-t-md ${selected ? "bg-accent-foreground" : "bg-accent-foreground/45"}`}
                    style={{ height: height ? `${height}%` : "2px" }} />
                </button>
                <div aria-hidden="true" className="h-6 pt-2 text-[11px] leading-none whitespace-nowrap text-muted-foreground tabular-nums">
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
