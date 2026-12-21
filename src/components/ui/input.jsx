import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

function Input({
  className,
  type,
  ...props
}) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        // Cozy theme (S10): a tonal well, no border. On focus it rises to
        // --card with the app's field ring (.field input:focus: a 1px
        // --brand-warm edge and the 3px --ring-focus halo at 12%), drawn as
        // shadows so nothing moves. 16px on phones (no iOS zoom), 15px above.
        "h-11 w-full min-w-0 rounded-lg border border-transparent bg-input px-4 py-1 text-base transition-[background-color,box-shadow] duration-(--dur-pop) ease-out outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:bg-card focus-visible:inset-ring-1 focus-visible:inset-ring-ring focus-visible:ring-3 focus-visible:ring-ring/12 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:inset-ring-1 aria-invalid:inset-ring-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/12 desktop:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Input }
