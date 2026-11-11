"use client";

import { CheckIcon, CircleIcon, XIcon } from "@phosphor-icons/react";
import type { components } from "@/lib/api/schema";
import { timelineSteps } from "@/lib/orders/status";

const dateTime = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh",
});

export function OrderTimeline({ order }: { order: components["schemas"]["OrderDetail"] }) {
  return (
    <ol aria-label="Tiến trình đơn hàng" className="space-y-6">
      {timelineSteps(order).map((step) => {
        const Icon = step.state === "cancelled" ? XIcon : step.state === "upcoming" ? CircleIcon : CheckIcon;
        const tone = step.state === "cancelled" ? "bg-destructive/10 text-destructive" : step.state === "upcoming" ? "bg-muted text-muted-foreground" : "bg-accent text-accent-foreground";
        return (
          <li key={step.label} aria-current={step.state === "current" ? "step" : undefined} className="flex min-w-0 items-start gap-3">
            <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${tone}`}><Icon aria-hidden="true" weight="regular" className="size-5" /></span>
            <div className="min-w-0 space-y-1">
              <p className="font-medium">{step.label}<span className="sr-only">{step.state === "done" ? ": Đã hoàn thành" : step.state === "upcoming" ? ": Sắp tới" : step.state === "current" ? ": Hiện tại" : ""}</span></p>
              {step.at && <time dateTime={step.at} className="block text-sm text-muted-foreground">{dateTime.format(new Date(step.at))}</time>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
