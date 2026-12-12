import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const badgeVariants = cva(
  "group/badge inline-flex min-h-5 w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-[2px] px-2 py-0.5 font-mono text-[11px] font-semibold tracking-[0.06em] uppercase whitespace-nowrap ring-1 ring-inset transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "bg-foreground text-background ring-transparent",
        secondary: "bg-secondary text-foreground ring-border",
        accent: "bg-[#E63900] text-white ring-transparent dark:bg-[#FF4D1A]",
        discount: "bg-foreground text-background ring-transparent",
        flash: "bg-[#E63900] text-white ring-transparent dark:bg-[#FF4D1A]",
        success:
          "bg-emerald-500/10 text-emerald-700 ring-emerald-600/25 dark:text-emerald-400 dark:ring-emerald-400/25",
        warning:
          "bg-amber-500/10 text-amber-800 ring-amber-600/25 dark:text-amber-300 dark:ring-amber-400/25",
        destructive:
          "bg-red-500/10 text-red-700 ring-red-600/25 dark:text-red-400 dark:ring-red-400/25",
        outline:
          "bg-background text-foreground ring-border",
        ghost:
          "ring-transparent hover:bg-secondary hover:text-foreground",
        link: "ring-transparent text-foreground underline underline-offset-4 hover:text-[#E63900]",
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
