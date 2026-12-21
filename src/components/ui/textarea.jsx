import * as React from "react"
import { cn } from "cn"

function Textarea({
  className,
  ...props
}) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        // Same well and focus ring as Input (S10).
        "flex field-sizing-content min-h-24 w-full resize-none rounded-lg border border-transparent bg-input px-4 py-3 text-base transition-[background-color,box-shadow] duration-(--dur-pop) ease-out outline-none placeholder:text-muted-foreground focus-visible:bg-card focus-visible:inset-ring-1 focus-visible:inset-ring-ring focus-visible:ring-3 focus-visible:ring-ring/12 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:inset-ring-1 aria-invalid:inset-ring-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/12 desktop:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
