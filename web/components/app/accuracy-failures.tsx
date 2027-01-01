"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";

import { SourceLabel } from "@/components/app/source-label";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { decimal } from "@/lib/format";
import { preciseEuro, ZONE_NAMES, type FailureNote, type ModelReport } from "@/lib/model-report";

export function AccuracyFailures({
  report,
  failures,
}: {
  report: ModelReport;
  failures: FailureNote[] | null;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="min-w-0 space-y-4 rounded-lg border bg-card p-4 sm:p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 id={`${id}-title`} className="text-sm font-semibold">
            Where the model gets it wrong
          </h2>
          <p className="text-[12.5px] text-muted-foreground">
            The ten largest price errors as a percentage of the actual rate, in their original order.
          </p>
        </div>
        <SourceLabel source="calculated" />
      </header>
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger render={<Button variant="outline" className="min-h-11" />}>
          {open ? "Hide the ten cases" : "Show the ten cases"}
          <ChevronDown aria-hidden="true" className={open ? "rotate-180" : ""} />
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-3 pt-4">
          <p className="text-[12.5px] text-muted-foreground">
            Actual prices are estimates from real listings, not confirmed bookings. Prediction ranges describe
            possible prices; they are different from the uncertainty intervals for average errors above. Each
            possible explanation is a hypothesis, not a proven cause.
          </p>
          <div className="flex flex-wrap gap-2">
            <SourceLabel source="real" />
            <SourceLabel source="predicted" />
          </div>
          {!failures && (
            <p role="status" className="rounded-lg border bg-muted p-3 text-sm">
              Reviewed explanations and saved percentage errors are unavailable or do not match this report.
              The actual and predicted prices below remain available.
            </p>
          )}
          <div className="divide-y">
            {report.worst_flats.map((flat, index) => {
              const note = failures?.[index];
              const reference = note?.reference ?? `F${String(index + 1).padStart(2, "0")}`;
              return (
                <details key={reference} className="group py-3 first:pt-0">
                  <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 items-center gap-2 text-sm">
                      <ChevronDown aria-hidden="true" className="size-4 shrink-0 group-open:rotate-180" />
                      <span className="font-semibold">{reference}</span>
                      <span className="tabular-nums">
                        {preciseEuro(flat.real_rate)} actual → {preciseEuro(flat.predicted_rate.likely)}{" "}
                        predicted
                      </span>
                    </span>
                    <span className="pl-6 text-[12.5px] tabular-nums">
                      {note
                        ? `${note.direction === "overestimated" ? "Overestimated" : "Underestimated"} by ${preciseEuro(note.absoluteError)} · ${decimal(note.percentageError)}%`
                        : "Saved error unavailable"}
                    </span>
                  </summary>
                  <div className="space-y-3 pt-3 text-sm">
                    <p className="text-[12.5px] text-muted-foreground">
                      {ZONE_NAMES[flat.distance_zone]} ·{" "}
                      {flat.bedrooms === null
                        ? "Bedrooms unknown"
                        : flat.bedrooms === 0
                          ? "Studio"
                          : `${flat.bedrooms} bedrooms`}{" "}
                      · {flat.guests === null ? "Guest capacity unknown" : `${flat.guests} guests`} · Baseline{" "}
                      {preciseEuro(flat.baseline_rate)} / night · Predicted range{" "}
                      {preciseEuro(flat.predicted_rate.low)} to {preciseEuro(flat.predicted_rate.high)} /
                      night
                    </p>
                    {note && (
                      <>
                        <h3 className="font-semibold">{note.title}</h3>
                        <div className="grid gap-4 xl:grid-cols-2">
                          <p>
                            <span className="font-semibold">Verified observations. </span>
                            {note.observed}
                          </p>
                          <p>
                            <span className="font-semibold">Possible explanation. </span>
                            {note.interpretation}
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
          <p className="text-[12.5px] text-muted-foreground">
            Case references are anonymous. No addresses or coordinates are shown. The reviewed analysis has no
            verified per-flat data-quality fault; exact locations, nearby-comparable counts and independent
            source-row checks were unavailable.
          </p>
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}
