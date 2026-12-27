"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { RotateCcw, TriangleAlert } from "lucide-react";
import dynamic from "next/dynamic";

import { useFlat } from "@/components/app/flat-provider";
import { SourceLabel } from "@/components/app/source-label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Flat } from "@/lib/flat";
import { fetchGrid } from "@/lib/prediction";

// MapLibre needs a browser.
const HexagonMap = dynamic(() => import("@/components/app/hexagon-map").then((file) => file.HexagonMap), {
  ssr: false,
});

/** Waits a moment first, so that a dragged slider sends one request. A newer flat cancels this one. */
async function loadGrid(flat: Flat, signal: AbortSignal) {
  await new Promise((resolve) => setTimeout(resolve, 250));
  signal.throwIfAborted();
  return fetchGrid(flat, AbortSignal.any([signal, AbortSignal.timeout(15_000)]));
}

export function IncomeMap() {
  const { flat } = useFlat();
  const { data, isError, isFetching, refetch } = useQuery({
    // Only the flat. Money never becomes part of a request.
    queryKey: ["predict-grid", flat],
    queryFn: ({ signal }) => loadGrid(flat, signal),
    // The old colours stay, dimmed, until the new ones arrive.
    placeholderData: keepPreviousData,
  });

  return (
    <section aria-labelledby="income-map" aria-busy={isFetching} className="min-w-0 space-y-3">
      <div className="flex min-h-6 flex-wrap items-center gap-2">
        <h2 id="income-map" className="text-sm font-semibold">
          Yearly income by area
        </h2>
        {data?.example && <Badge variant="outline">Example data</Badge>}
      </div>
      <div className="relative h-[60vh] min-h-96 overflow-hidden rounded-lg border bg-muted">
        <HexagonMap grid={data} dimmed={isFetching} />
        {isFetching && (
          <p
            role="status"
            className="absolute top-3 left-3 rounded-lg border bg-card px-3 py-2 text-sm text-card-foreground"
          >
            {data ? "Updating predictions…" : "Loading predictions…"}
          </p>
        )}
        {isError && (
          <div className="absolute inset-0 grid place-items-center p-4">
            <div className="max-w-sm rounded-lg border bg-card p-6 text-sm text-card-foreground">
              <div role="alert">
                <TriangleAlert aria-hidden="true" className="mb-3 size-5 text-muted-foreground" />
                <h3 className="font-semibold">Predictions unavailable</h3>
                <p className="mt-2 text-muted-foreground">
                  Check that the local prediction service is running, then try again. Your flat details are
                  saved.
                </p>
              </div>
              <Button variant="outline" className="mt-4 min-h-11" onClick={() => refetch()}>
                <RotateCcw aria-hidden="true" />
                Try again
              </Button>
            </div>
          </div>
        )}
      </div>
      {data && (
        <div className="space-y-2 text-[12.5px] text-muted-foreground">
          <p className="flex flex-wrap items-center gap-2">
            <SourceLabel source="predicted" />
            Colours: the yearly income of the flat you described, before tax and costs, if it stood in that
            hexagon.
          </p>
          {data.example ? (
            <p>These colours and dots are made up. They are not predictions for your flat or real flats.</p>
          ) : (
            <p className="flex flex-wrap items-center gap-2">
              <SourceLabel source="real" />
              Dots: flats on Airbnb, at rounded positions.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
