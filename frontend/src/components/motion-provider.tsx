"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";

/**
 * Bọc toàn bộ ứng dụng để tôn trọng tùy chọn prefers-reduced-motion của hệ điều hành.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
