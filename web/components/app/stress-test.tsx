"use client";

import { RotateCcw } from "lucide-react";
import { useId } from "react";

import { Placeholder } from "@/components/app/loading";
import { SourceLabel } from "@/components/app/source-label";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import type { StressChanges } from "@/lib/finance";
import { percent } from "@/lib/format";

export const NO_STRESS: StressChanges = { nights: 0, rate: 0, costs: 0 };
const PRESET: StressChanges = { nights: -0.2, rate: -0.1, costs: 0.15 };
const CONTROLS = [
  { key: "nights", label: "Nights booked", min: -40, max: 0 },
  { key: "rate", label: "Nightly price", min: -30, max: 0 },
  { key: "costs", label: "Yearly costs", min: 0, max: 50 },
] as const;

/** As high as the real one, so that the results below it stay in place. */
export function StressTestLoading() {
  return (
    <div className="min-w-0 space-y-5 rounded-lg border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl">Stress test</h2>
        <SourceLabel source="entered" />
      </div>
      <Placeholder className="h-9" />
      <div className="space-y-4">
        {CONTROLS.map(({ key, label }) => (
          <div key={key} className="text-sm">
            {label}
            <div className="flex h-11 items-center">
              <Placeholder className="h-2 flex-1" />
            </div>
          </div>
        ))}
      </div>
      <Placeholder className="h-11 w-64 max-w-full" />
      <Placeholder className="h-4 w-full max-w-md" />
    </div>
  );
}

export function StressTest({
  changes,
  onChange,
}: {
  changes: StressChanges;
  onChange: (changes: StressChanges) => void;
}) {
  const id = useId();
  const active = Object.values(changes).some((value) => value !== 0);
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="min-w-0 space-y-5 rounded-lg border bg-card p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`${id}-title`} className="font-display text-2xl">
          Stress test
        </h2>
        <SourceLabel source="entered" />
      </div>
      <p id={`${id}-help`} className="text-[12.5px] text-muted-foreground">
        Try fewer bookings, lower prices or higher costs. Changes are relative percentages, not percentage
        points. Your original inputs stay saved.
      </p>
      <div className="space-y-4">
        {CONTROLS.map(({ key, label, min, max }) => (
          <div key={key}>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span id={`${id}-${key}`}>{label}</span>
              <span aria-hidden="true" className="tabular-nums">
                {changes[key] > 0 ? "+" : ""}
                {percent(changes[key])}
              </span>
            </div>
            <Slider
              aria-labelledby={`${id}-${key}`}
              aria-describedby={`${id}-help`}
              format={{ style: "unit", unit: "percent" }}
              locale="en-US"
              className="flex min-h-11 items-center [&_[data-slot=slider-thumb]]:after:-inset-4 [&>div]:min-h-11"
              min={min}
              max={max}
              step={1}
              value={[Math.round(changes[key] * 100)]}
              onValueChange={(value) =>
                onChange({ ...changes, [key]: (Array.isArray(value) ? value[0] : value) / 100 })
              }
            />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="min-h-11" onClick={() => onChange({ ...PRESET })}>
          Apply pessimistic preset
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => onChange({ ...NO_STRESS })}
        >
          <RotateCcw aria-hidden="true" /> Reset
        </Button>
      </div>
      <p
        role="status"
        className={
          active
            ? "rounded-md border border-primary/30 bg-primary/10 p-3 text-sm font-semibold"
            : "text-[12.5px] text-muted-foreground"
        }
      >
        {active
          ? "Stress test is on"
          : "No adjustments. Original model prediction and calculated results are shown."}
      </p>
      {active && (
        <p className="text-[12.5px] text-muted-foreground">
          Adjusted results below are app-calculated scenarios. Scenario bounds combine adjusted price and
          booking bounds; they are not calibrated model prediction ranges. Tenant rent and owner costs stay
          unchanged.
        </p>
      )}
    </section>
  );
}
