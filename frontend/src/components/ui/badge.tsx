import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const badgeVariants = cva(
  "group/badge inline-flex min-h-6 w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-tight whitespace-nowrap ring-1 ring-inset transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3.5",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground ring-transparent [a]:hover:bg-primary/90",
        secondary:
          "bg-secondary text-secondary-foreground ring-border/80 [a]:hover:bg-secondary/80",
        accent:
          "bg-accent text-accent-foreground ring-accent-foreground/20 [a]:hover:bg-accent/80",
        discount:
          "bg-neutral-950/82 text-white ring-white/15 shadow-sm backdrop-blur-md",
        flash:
          "bg-gradient-to-r from-red-600 to-rose-500 text-white ring-white/20 shadow-sm shadow-red-600/25",
        success:
          "bg-emerald-500/12 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300 dark:ring-emerald-400/25",
        warning:
          "bg-amber-500/12 text-amber-800 ring-amber-500/25 dark:text-amber-300 dark:ring-amber-400/25",
        destructive:
          "bg-red-500/12 text-red-700 ring-red-500/25 dark:text-red-300 dark:ring-red-400/25 [a]:hover:bg-red-500/20",
        outline:
          "bg-card text-foreground ring-border [a]:hover:bg-secondary [a]:hover:text-foreground",
        ghost:
          "ring-transparent hover:bg-secondary hover:text-foreground",
        link: "ring-transparent text-accent-foreground underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
