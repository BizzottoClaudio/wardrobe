import { Progress as ProgressPrimitive } from "@base-ui/react/progress"
import { cn } from "cn"

function Progress({
  className,
  children,
  value,
  ...props
}) {
  return (
    <ProgressPrimitive.Root
      value={value}
      data-slot="progress"
      className={cn("flex flex-wrap gap-3", className)}
      {...props}
    >
      {children}
      <ProgressTrack>
        <ProgressIndicator />
      </ProgressTrack>
    </ProgressPrimitive.Root>
  )
}

function ProgressTrack({
  className,
  ...props
}) {
  return (
    <ProgressPrimitive.Track
      className={cn(
        "relative flex h-2 w-full items-center overflow-x-hidden rounded-full bg-muted",
        className
      )}
      data-slot="progress-track"
      {...props}
    />
  )
}

function ProgressIndicator({
  className,
  ...props
}) {
  return (
    <ProgressPrimitive.Indicator
      data-slot="progress-indicator"
      className={cn(
        "h-full rounded-full bg-primary transition-[width] duration-(--dur-panel) ease-out motion-reduce:transition-none",
        // S13: indeterminate (value null). Base UI gives the bar no width, so it
        // would vanish: a 40% bar slides across the track instead (the exit
        // keyframes of tw-animate-css, from -100% to +350% of its own width);
        // with reduced motion it stays still, full width and softer.
        "data-indeterminate:transition-none motion-safe:data-indeterminate:w-2/5 motion-safe:data-indeterminate:-translate-x-full motion-safe:data-indeterminate:animate-out motion-safe:data-indeterminate:slide-out-to-right-[350%] motion-safe:data-indeterminate:repeat-infinite motion-safe:data-indeterminate:duration-[1.4s] motion-safe:data-indeterminate:ease-in-out motion-reduce:data-indeterminate:w-full motion-reduce:data-indeterminate:opacity-40",
        className
      )}
      {...props}
    />
  )
}

function ProgressLabel({
  className,
  ...props
}) {
  return (
    <ProgressPrimitive.Label
      className={cn("text-sm font-medium", className)}
      data-slot="progress-label"
      {...props}
    />
  )
}

function ProgressValue({
  className,
  ...props
}) {
  return (
    <ProgressPrimitive.Value
      className={cn(
        "ml-auto text-sm text-muted-foreground tabular-nums",
        className
      )}
      data-slot="progress-value"
      {...props}
    />
  )
}

export {
  Progress,
  ProgressTrack,
  ProgressIndicator,
  ProgressLabel,
  ProgressValue,
}
