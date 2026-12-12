import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center rounded-[4px] border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-[background-color,border-color,color,transform] duration-150 ease-(--ease-spring) outline-none select-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 active:not-aria-[haspopup]:scale-[0.985] disabled:pointer-events-none disabled:opacity-45 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/25 motion-reduce:transform-none motion-reduce:transition-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-[#E63900] hover:text-white dark:hover:bg-[#FF5526] dark:hover:text-white",
        accent:
          "bg-[#E63900] text-white hover:bg-[#CC3300] dark:bg-[#FF4D1A] dark:hover:bg-[#E63900]",
        flash:
          "bg-[#E63900] text-white hover:bg-[#CC3300] dark:bg-[#FF4D1A] dark:hover:bg-[#E63900]",
        outline:
          "border-border bg-background text-foreground hover:border-foreground hover:bg-foreground hover:text-background aria-expanded:border-foreground aria-expanded:bg-foreground aria-expanded:text-background",
        secondary:
          "border-border bg-secondary text-secondary-foreground hover:border-foreground/40 hover:bg-secondary/75 aria-expanded:bg-secondary",
        ghost:
          "hover:bg-secondary hover:text-foreground aria-expanded:bg-secondary aria-expanded:text-foreground",
        destructive:
          "border-destructive/35 bg-destructive/8 text-destructive hover:border-destructive hover:bg-destructive hover:text-white",
        link: "text-foreground underline underline-offset-4 hover:text-[#E63900] dark:hover:text-[#FF5526]",
      },
      size: {
        default:
          "h-9 gap-2 px-3.5 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        xs: "h-7 gap-1 rounded-[3px] px-2.5 text-xs in-data-[slot=button-group]:rounded-[3px] has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 rounded-[3px] px-3 text-[0.8125rem] in-data-[slot=button-group]:rounded-[3px] has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 gap-2 px-5 text-sm font-semibold has-data-[icon=inline-end]:pr-3.5 has-data-[icon=inline-start]:pl-3.5",
        icon: "size-9",
        "icon-xs":
          "size-7 rounded-[3px] in-data-[slot=button-group]:rounded-[3px] [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-8 rounded-[3px] in-data-[slot=button-group]:rounded-[3px]",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
