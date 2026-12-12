"use client";

import { WakeUpNotice } from "@/components/wake-up-notice";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12 md:px-8">
      <WakeUpNotice onRetry={reset} />
    </main>
  );
}
