import * as React from "react"
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground shadow hover:bg-primary/80",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground shadow hover:bg-destructive/80",
        outline: "border-[rgba(255,228,196,0.18)] bg-[rgba(28,22,19,0.42)] text-foreground backdrop-blur-md",
        success: "border-[#52B788]/35 bg-[#52B788]/15 text-[#9EE2BF]",
        warning: "border-[#E5A95C]/35 bg-[#E5A95C]/15 text-[#F2C078]",
        error: "border-[#EF6F6C]/35 bg-[#EF6F6C]/15 text-[#F9ABA9]",
        info: "border-[#38BDF8]/35 bg-[#38BDF8]/15 text-[#93DBFC]",
        neutral: "border-[rgba(255,228,196,0.14)] bg-[rgba(38,30,26,0.46)] text-[#C8B9AD] backdrop-blur-md",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant,
  ...props
}) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
