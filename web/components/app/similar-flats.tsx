"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import dynamic from "next/dynamic";
import { useMemo } from "react";

import { LoadingText, Placeholder } from "@/components/app/loading";
import { SourceLabel } from "@/components/app/source-label";
import { NotUpdatedBadge, UpdatePanel } from "@/components/app/update-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { describeSize, type Pin } from "@/lib/flat";
import { count, decimal, euro, percent } from "@/lib/format";
import type { UpdateState } from "@/lib/newest";
import type { Similar } from "@/lib/prediction";

// MapLibre needs a browser.
const SimilarMap = dynamic(() => import("@/components/app/similar-map").then((file) => file.SimilarMap), {
  ssr: false,
  loading: () => <Placeholder className="size-full rounded-none" />,
});

function SimilarTable({ flats }: { flats: Similar["flats"] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">
            <span aria-hidden="true">#</span>
            <span className="sr-only">Number on the map</span>
          </TableHead>
          <TableHead scope="col">Flat</TableHead>
          {[
            ["Price", "EUR per night"],
            ["Booked", "of the year"],
            ["Distance", "from your pin"],
          ].map(([label, unit]) => (
            <TableHead key={label} scope="col" className="h-auto py-2 text-right whitespace-normal">
              {label} <span className="block text-xs font-normal text-muted-foreground">{unit}</span>
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {flats.map((flat, index) => (
          <TableRow key={index}>
            <TableCell className="text-muted-foreground tabular-nums">{index + 1}</TableCell>
            <TableCell className="whitespace-normal">{describeSize(flat)}</TableCell>
            <TableCell className="text-right tabular-nums">{euro(flat.rate)}</TableCell>
            <TableCell className="text-right tabular-nums">{percent(flat.nights)}</TableCell>
            <TableCell className="text-right tabular-nums">{decimal(flat.distance)} km</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** Real flats like the one of the user. `pin` is the one the answer belongs to. */
export function SimilarFlats({
  pin,
  answer: data,
  state,
  onRetry,
}: {
  pin: Pin | undefined;
  answer: Similar | undefined;
  state: UpdateState;
  onRetry: () => void;
}) {
  const positions = useMemo(() => data?.flats.map((similar) => similar.position), [data]);
  const loading = state === "loading" || state === "updating";

  const section = (
    <section aria-labelledby="similar-flats" aria-busy={loading} className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="similar-flats" className="font-display text-2xl">
          Similar flats
        </h2>
        {data && !data.example && <SourceLabel source="real" />}
        {data?.example && <Badge variant="outline">Example data</Badge>}
        {data && <NotUpdatedBadge />}
        {loading && (
          <span aria-live="polite" className="text-sm">
            <LoadingText>{data ? "Updating similar flats…" : "Loading similar flats…"}</LoadingText>
          </span>
        )}
      </div>
      {state === "loading" && (
        <div className="space-y-4">
          <Placeholder className="h-5 w-full max-w-lg" />
          <Placeholder className="h-80 rounded-lg" />
          <div className="space-y-3">
            {Array.from({ length: 5 }, (_, row) => (
              <Placeholder key={row} className="h-6" />
            ))}
          </div>
        </div>
      )}
      {!data && state === "failed" && (
        <div className="rounded-lg border bg-card p-6 text-sm">
          <div role="alert">
            <TriangleAlert aria-hidden="true" className="mb-3 size-5 text-muted-foreground" />
            <h3 className="font-semibold">Similar flats unavailable</h3>
            <p className="mt-2 text-muted-foreground">
              Check that the local prediction service is running and that the listing data is on this
              computer.
            </p>
          </div>
          <Button variant="outline" className="mt-4 min-h-11" onClick={onRetry}>
            <RotateCcw aria-hidden="true" />
            Load similar flats again
          </Button>
        </div>
      )}
      {data && pin && positions && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {data.example
              ? "These flats are made up. They are not real listings."
              : `The ${count(data.flats.length)} Tirana flats in our data most like yours in size, amenities, shortest stay, cleaning fee and distance, the closest match first.`}
          </p>
          <div className="relative h-80 overflow-hidden rounded-lg border bg-muted">
            <SimilarMap pin={pin} positions={positions} />
          </div>
          <SimilarTable flats={data.flats} />
          {!data.example && (
            <p className="text-[12.5px] text-muted-foreground">
              Real prices per booked night without cleaning fee, and real nights booked, over 12 months.
              Positions are rounded to about 100 m. The model learned from these flats, so they do not test
              its prediction.
            </p>
          )}
        </div>
      )}
    </section>
  );
  return data ? (
    <UpdatePanel state={state} name="similar flats" onRetry={onRetry}>
      {section}
    </UpdatePanel>
  ) : (
    section
  );
}
