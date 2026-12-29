"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { RotateCcw, TriangleAlert } from "lucide-react";
import dynamic from "next/dynamic";
import { useMemo } from "react";

import { useFlat } from "@/components/app/flat-provider";
import { SourceLabel } from "@/components/app/source-label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Flat, Pin } from "@/lib/flat";
import { count, decimal, euro, percent } from "@/lib/format";
import { fetchSimilar, type Similar } from "@/lib/prediction";
import { cn } from "@/lib/utils";

// MapLibre needs a browser.
const SimilarMap = dynamic(() => import("@/components/app/similar-map").then((file) => file.SimilarMap), {
  ssr: false,
});

/** Waits a moment first, so that a dragged slider sends one request. A newer flat cancels this one. */
async function loadSimilar(flat: Flat, pin: Pin, signal: AbortSignal) {
  await new Promise((resolve) => setTimeout(resolve, 250));
  signal.throwIfAborted();
  return { pin, ...(await fetchSimilar(flat, pin, AbortSignal.any([signal, AbortSignal.timeout(15_000)]))) };
}

function describe({ bedrooms, guests }: Similar["flats"][number]) {
  const parts = [];
  if (bedrooms === null) parts.push("Bedrooms not known");
  else if (bedrooms === 0) parts.push("Studio");
  else parts.push(`${count(bedrooms)} ${bedrooms === 1 ? "bedroom" : "bedrooms"}`);
  if (guests === null) parts.push("guests not known");
  else parts.push(`${count(guests)} ${guests === 1 ? "guest" : "guests"}`);
  return parts.join(", ");
}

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
            <TableCell className="whitespace-normal">{describe(flat)}</TableCell>
            <TableCell className="text-right tabular-nums">{euro(flat.rate)}</TableCell>
            <TableCell className="text-right tabular-nums">{percent(flat.nights)}</TableCell>
            <TableCell className="text-right tabular-nums">{decimal(flat.distance)} km</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function SimilarFlats() {
  const { flat, pin } = useFlat();
  const { data, isError, isFetching, refetch } = useQuery({
    // Only the flat and its pin. Money never becomes part of a request.
    queryKey: ["similar", flat, pin],
    queryFn: ({ signal }) => loadSimilar(flat, pin!, signal),
    enabled: pin !== null,
    // The old flats stay, dimmed, until the new ones arrive.
    placeholderData: keepPreviousData,
  });
  const positions = useMemo(() => data?.flats.map((similar) => similar.position), [data]);

  // The results above already ask for a location.
  if (!pin) return null;

  return (
    <section aria-labelledby="similar-flats" aria-busy={isFetching} className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="similar-flats" className="font-display text-2xl">
          Similar flats
        </h2>
        {data && !data.example && <SourceLabel source="real" />}
        {data?.example && <Badge variant="outline">Example data</Badge>}
      </div>
      {isFetching && (
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {data ? "Updating similar flats…" : "Loading similar flats…"}
        </p>
      )}
      {isError && !isFetching && (
        <div className="rounded-lg border bg-card p-6 text-sm">
          <div role="alert">
            <TriangleAlert aria-hidden="true" className="mb-3 size-5 text-muted-foreground" />
            <h3 className="font-semibold">Similar flats unavailable</h3>
            <p className="mt-2 text-muted-foreground">
              Check that the local prediction service is running and that the listing data is on this
              computer.
            </p>
          </div>
          <Button variant="outline" className="mt-4 min-h-11" onClick={() => refetch()}>
            <RotateCcw aria-hidden="true" />
            Load similar flats again
          </Button>
        </div>
      )}
      {data && positions && (
        <div className={cn("space-y-4 transition-opacity", isFetching && "opacity-50")}>
          <p className="text-sm text-muted-foreground">
            {data.example
              ? "These flats are made up. They are not real listings."
              : `The ${count(data.flats.length)} Tirana flats in our data most like yours in size, amenities, shortest stay, cleaning fee and distance, the closest match first.`}
          </p>
          <div className="relative h-80 overflow-hidden rounded-lg border bg-muted">
            <SimilarMap pin={data.pin} positions={positions} />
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
}
