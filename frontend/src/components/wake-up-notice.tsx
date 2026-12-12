"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowClockwiseIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";

const MAX_RETRIES = 10;
const RETRY_SECONDS = 6;

type WakeUpNoticeProps = {
  title?: string;
  message?: string;
  onRetry?: () => void;
};

/**
 * Displays a cold-start recovery banner and auto-refreshes when the Render Free backend wakes up.
 */
export function WakeUpNotice({
  title = "Máy chủ demo đang khởi động lại...",
  message,
  onRetry,
}: WakeUpNoticeProps) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(RETRY_SECONDS);
  const autoRetrying = attempt < MAX_RETRIES;

  useEffect(() => {
    if (!autoRetrying) return;
    const timer = window.setTimeout(() => {
      if (secondsLeft <= 1) {
        setAttempt((current) => current + 1);
        setSecondsLeft(RETRY_SECONDS);
        onRetry?.();
        router.refresh();
      } else {
        setSecondsLeft((current) => current - 1);
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [autoRetrying, onRetry, router, secondsLeft]);

  function retryNow() {
    setSecondsLeft(RETRY_SECONDS);
    onRetry?.();
    router.refresh();
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={autoRetrying}
      className="space-y-4 rounded-xl border border-amber-500/30 bg-amber-50/70 p-6 text-foreground dark:border-amber-400/25 dark:bg-amber-950/25"
    >
      <div className="flex items-start gap-3">
        <ArrowClockwiseIcon
          weight="bold"
          aria-hidden="true"
          className={`mt-0.5 size-5 shrink-0 text-amber-700 dark:text-amber-300 ${
            autoRetrying ? "animate-spin motion-reduce:animate-none" : ""
          }`}
        />
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold tracking-tight">{title}</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {message ? `${message} ` : ""}
            Backend demo chạy trên gói miễn phí (Render Free) và tự tạm nghỉ sau 15 phút không có truy cập, nên lần mở đầu cần khoảng 30–60 giây để khởi động lại. Trang sẽ tự tải lại khi máy chủ sẵn sàng, hoặc bạn có thể đợi một lát rồi bấm &ldquo;Thử lại ngay&rdquo; / F5.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={retryNow} className="h-10 rounded-lg px-4 text-sm font-semibold">
          Thử lại ngay
        </Button>
        <span className="text-xs text-muted-foreground tabular-nums">
          {autoRetrying
            ? `Tự thử lại sau ${secondsLeft}s (${attempt + 1}/${MAX_RETRIES})`
            : `Đã thử tự động ${MAX_RETRIES} lần. Vui lòng đợi thêm vài giây rồi bấm "Thử lại ngay" hoặc F5.`}
        </span>
      </div>
    </div>
  );
}
