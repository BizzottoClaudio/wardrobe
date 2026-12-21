"use client"

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { cn } from "cn"
import { CheckIcon } from "@phosphor-icons/react"

function Checkbox({
  className,
  ...props
}) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        // Cozy theme (S10): a control edge stays (a checkbox needs a visible
        // boundary), drawn as an inset ring so it fills cleanly when checked.
        // Focus: the app's pressable outline; inside a choice card the card
        // shows it instead.
        "peer relative flex size-[18px] shrink-0 items-center justify-center rounded-sm border-0 bg-card inset-ring-[1.5px] inset-ring-foreground/30 transition-[background-color,box-shadow] duration-(--dur-press) ease-out outline-none group-has-disabled/field:opacity-50 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring group-has-[>[data-slot=field]]/field-label:focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:inset-ring-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/12 data-checked:bg-primary data-checked:text-primary-foreground data-checked:inset-ring-primary",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none [&>svg]:size-3.5"
      >
        <CheckIcon weight="bold" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
