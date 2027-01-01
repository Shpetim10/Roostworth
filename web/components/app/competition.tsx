"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";

import { LoadingText, Placeholder } from "@/components/app/loading";
import { NumberCard } from "@/components/app/number-card";
import { NotUpdatedBadge, UpdatePanel } from "@/components/app/update-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { count, decimal, euro } from "@/lib/format";
import type { UpdateState } from "@/lib/newest";
import type { Segment } from "@/lib/prediction";

/** The group of real flats that the flat of the user competes with. */
export function Competition({
  answer: data,
  state,
  onRetry,
  stressed,
}: {
  answer: Segment | undefined;
  state: UpdateState;
  onRetry: () => void;
  stressed: boolean;
}) {
  const loading = state === "loading" || state === "updating";

  const section = (
    <section aria-labelledby="competition" aria-busy={loading} className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="competition" className="font-display text-2xl">
          You compete in
        </h2>
        {data?.example && <Badge variant="outline">Example data</Badge>}
        {data && <NotUpdatedBadge />}
        {loading && (
          <span aria-live="polite" className="text-sm">
            <LoadingText>{data ? "Updating the group…" : "Loading the group…"}</LoadingText>
          </span>
        )}
      </div>
      {state === "loading" && (
        <>
          <div className="space-y-2">
            <Placeholder className="h-5 w-64 max-w-full" />
            <Placeholder className="h-4 w-full max-w-md" />
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <NumberCard title="Typical price" unit="EUR per night" source="real" />
            <NumberCard title="Typical stay" unit="nights" source="real" />
          </div>
        </>
      )}
      {!data && state === "failed" && (
        <div className="rounded-lg border bg-card p-6 text-sm">
          <div role="alert">
            <TriangleAlert aria-hidden="true" className="mb-3 size-5 text-muted-foreground" />
            <h3 className="font-semibold">Group unavailable</h3>
            <p className="mt-2 text-muted-foreground">
              Check that the local prediction service is running. The prediction above is not affected.
            </p>
          </div>
          <Button variant="outline" className="mt-4 min-h-11" onClick={onRetry}>
            <RotateCcw aria-hidden="true" />
            Load the group again
          </Button>
        </div>
      )}
      {data && (
        <>
          <div className="space-y-1 text-sm">
            <p className="text-base font-semibold">{data.name}</p>
            <p className="text-muted-foreground">{data.description}</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <NumberCard
              title="Typical price"
              value={euro(data.typical_rate)}
              unit="EUR per night"
              source="real"
            >
              The middle price of its flats in Tirana, without cleaning fee.
            </NumberCard>
            <NumberCard
              title="Typical stay"
              value={data.typical_stay === null ? undefined : decimal(data.typical_stay)}
              unit="nights"
              source="real"
              empty={data.typical_stay === null ? "Not known for this group." : undefined}
            >
              The middle stay of its flats in Tirana and similar cities, as far as it is known.
            </NumberCard>
          </div>
          <div className="space-y-2 text-[12.5px] text-muted-foreground">
            <p>
              {data.example
                ? "This group and its figures are made up. They are not real listings."
                : `The group has ${count(data.size)} real listings in Tirana and similar cities. It is the closest one to your flat in predicted price, bedrooms, guests, number of amenities and distance to the centre, so not every word of its name has to fit your flat.`}
            </p>
            <p>
              An amenity you did not select counts as missing.
              {stressed && " The stress test does not change this part."}
            </p>
          </div>
        </>
      )}
    </section>
  );
  return data ? (
    <UpdatePanel state={state} name="group figures" onRetry={onRetry}>
      {section}
    </UpdatePanel>
  ) : (
    section
  );
}
