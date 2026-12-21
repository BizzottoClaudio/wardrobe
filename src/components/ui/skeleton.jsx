import { cn } from "cn"

function Skeleton({
  className,
  ...props
}) {
  return (
    <div
      data-slot="skeleton"
      // S10: --muted is --wash-2, so the block reads on paper and on cards
      // (N19); it holds still with reduced motion.
      className={cn("animate-pulse rounded-lg bg-muted motion-reduce:animate-none", className)}
      {...props}
    />
  )
}

export { Skeleton }
