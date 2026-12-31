"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { createContext, type ReactNode, useContext } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { UpdateState } from "@/lib/newest";
import { cn } from "@/lib/utils";

const State = createContext<UpdateState>("current");

/** For the heading of a section: says that its figures belong to an earlier flat. */
export function NotUpdatedBadge() {
  if (useContext(State) !== "failed") return null;
  return (
    <Badge variant="outline">
      <TriangleAlert aria-hidden="true" />
      Not updated
    </Badge>
  );
}

/** Holds the last figures: slightly dimmed while newer ones are on their way, marked if those failed. */
export function UpdatePanel({
  state,
  name,
  onRetry,
  children,
}: {
  state: UpdateState;
  /** What the figures are, for the message and the button, such as "similar flats". */
  name: string;
  onRetry: () => void;
  children: ReactNode;
}) {
  // Inside a panel in the same state, dimming or warning twice would be too much.
  const outer = useContext(State);
  return (
    <State.Provider value={state}>
      {state === "failed" && outer !== "failed" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4 text-sm">
          <p role="alert" className="flex min-w-0 flex-1 basis-60 items-start gap-2">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span>
              <strong className="font-semibold">Not updated.</strong> The {name} below still belong to the
              flat before your last change. Check that the local prediction service is running.
            </span>
          </p>
          <Button variant="outline" className="min-h-11" onClick={onRetry}>
            <RotateCcw aria-hidden="true" />
            Update {name}
          </Button>
        </div>
      )}
      <div
        aria-busy={state === "updating"}
        className={cn("transition-opacity", state === "updating" && outer !== "updating" && "opacity-60")}
      >
        {children}
      </div>
    </State.Provider>
  );
}
