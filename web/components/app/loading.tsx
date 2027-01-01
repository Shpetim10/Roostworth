import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** The shape of something that is on its way. A band of light crosses it, unless the user prefers less motion. */
export function Placeholder({ className }: { className?: string }) {
  return (
    <Skeleton
      aria-hidden="true"
      className={cn(
        "relative animate-none overflow-hidden bg-accent after:absolute after:inset-0 after:animate-sweep after:bg-linear-to-r after:from-transparent after:via-primary/15 after:to-transparent motion-reduce:after:hidden dark:after:via-primary/25",
        className,
      )}
    />
  );
}

/** Says what is loading or updating. Put it into an element that announces it, such as role="status". */
export function LoadingText({ children }: { children: ReactNode }) {
  return (
    // High-contrast modes remove the gradient, and the letters would stay transparent.
    <span className="shimmer text-muted-foreground shimmer-color-foreground forced-colors:shimmer-none">
      {children}
    </span>
  );
}
