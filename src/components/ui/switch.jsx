import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cn } from "cn"

function Switch({
  className,
  size = "default",
  ...props
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        // Cozy theme (S10): a larger, softer track; the thumb is raised paper
        // with a warm shadow and slides on --ease-out (instant with reduced
        // motion). Focus: the app's pressable outline.
        "peer group/switch relative inline-flex shrink-0 items-center rounded-full border-2 border-transparent transition-[background-color] duration-(--dur-pop) ease-out outline-none group-has-[>[data-slot=field]]/field-label:focus-visible:outline-none after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:inset-ring-1 aria-invalid:inset-ring-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/12 data-[size=default]:h-6 data-[size=default]:w-10 data-[size=sm]:h-5 data-[size=sm]:w-8 data-checked:bg-primary data-unchecked:bg-foreground/20 data-disabled:cursor-not-allowed data-disabled:opacity-50 motion-reduce:transition-none",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block rounded-full bg-card shadow-sm ring-0 transition-[translate] duration-(--dur-pop) ease-out group-data-[size=default]/switch:size-5 group-data-[size=sm]/switch:size-4 group-data-[size=default]/switch:data-checked:translate-x-4 group-data-[size=sm]/switch:data-checked:translate-x-3 group-data-[size=default]/switch:data-unchecked:translate-x-0 group-data-[size=sm]/switch:data-unchecked:translate-x-0 motion-reduce:transition-none"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
