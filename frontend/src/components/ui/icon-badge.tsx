import type { ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const iconBadgeVariants = cva(
  "inline-flex shrink-0 items-center justify-center ring-1 ring-inset shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]",
  {
    variants: {
      tone: {
        accent:
          "bg-gradient-to-b from-blue-500/16 to-blue-600/8 text-accent-foreground ring-blue-600/20 dark:from-blue-400/20 dark:to-blue-500/10 dark:ring-blue-400/25",
        flash:
          "bg-gradient-to-b from-red-500/18 to-orange-500/10 text-red-600 ring-red-500/25 dark:text-red-400 dark:ring-red-400/25",
        success:
          "bg-gradient-to-b from-emerald-500/16 to-emerald-600/8 text-emerald-700 ring-emerald-600/20 dark:text-emerald-300 dark:ring-emerald-400/25",
        warning:
          "bg-gradient-to-b from-amber-500/18 to-amber-600/10 text-amber-700 ring-amber-500/25 dark:text-amber-300 dark:ring-amber-400/25",
        neutral:
          "bg-gradient-to-b from-secondary to-secondary/70 text-foreground ring-border/80",
        dark:
          "bg-gradient-to-b from-neutral-800 to-neutral-950 text-white ring-white/15 dark:from-neutral-100 dark:to-neutral-300 dark:text-neutral-950",
      },
      size: {
        sm: "size-8 rounded-lg [&>svg]:size-4",
        md: "size-11 rounded-xl [&>svg]:size-5",
        lg: "size-12 rounded-2xl [&>svg]:size-6",
      },
    },
    defaultVariants: {
      tone: "accent",
      size: "md",
    },
  }
);

/**
 * Hộp biểu tượng có viền gia công giúp icon sắc nét, có chiều sâu thay vì đứng trơ trên nền.
 */
export function IconBadge({
  children,
  tone,
  size,
  className,
}: VariantProps<typeof iconBadgeVariants> & {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span aria-hidden="true" className={cn(iconBadgeVariants({ tone, size }), className)}>
      {children}
    </span>
  );
}
