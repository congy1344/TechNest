"use client";

import { useEffect, useState } from "react";
import { ArrowClockwiseIcon } from "@phosphor-icons/react";

type SlowLoadHintProps = {
  delayMs?: number;
  message?: string;
};

/**
 * Displays a delayed cold-start notice while a server-rendered route waits on the Render Free backend.
 */
export function SlowLoadHint({
  delayMs = 3500,
  message = "Máy chủ demo (Render Free) tự tạm nghỉ sau 15 phút không có truy cập nên lần mở đầu cần khoảng 30–60 giây để khởi động lại. Dữ liệu sẽ tự hiển thị ngay khi sẵn sàng.",
}: SlowLoadHintProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-50/70 px-4 py-3 text-sm leading-relaxed text-foreground dark:border-amber-400/25 dark:bg-amber-950/25"
    >
      <ArrowClockwiseIcon
        weight="bold"
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 animate-spin text-amber-700 motion-reduce:animate-none dark:text-amber-300"
      />
      <p className="text-muted-foreground">
        <span className="font-semibold text-foreground">Đang đánh thức máy chủ demo… </span>
        {message}
      </p>
    </div>
  );
}
