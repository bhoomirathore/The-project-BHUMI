import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-[transform,box-shadow,background-color,border-color,color] duration-300 ease-glass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-transparent active:translate-y-[1px] active:scale-[0.985] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "glass-btn-primary font-semibold",
        destructive:
          "bg-destructive text-destructive-foreground border border-[rgba(255,200,196,0.28)] shadow-[inset_0_1px_0_0_rgba(255,230,228,0.28),0_6px_16px_-4px_rgba(0,0,0,0.5)] hover:bg-destructive/90 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-6px_rgba(239,111,108,0.35)]",
        outline:
          "glass-btn-secondary",
        secondary:
          "glass-btn-secondary",
        ghost: "text-foreground hover:bg-[rgba(229,169,92,0.12)] hover:text-[#FAF5F0]",
        link: "text-primary underline-offset-4 hover:underline hover:text-[#F2C078]",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

const Button = React.forwardRef(({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : "button"
  return (
    <Comp
      className={cn(buttonVariants({ variant, size, className }))}
      ref={ref}
      {...props}
    />
  )
})
Button.displayName = "Button"

export { Button, buttonVariants }
