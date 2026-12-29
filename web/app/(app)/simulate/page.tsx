import type { Metadata } from "next";
import { Suspense } from "react";

import { FlatForm } from "@/components/app/flat-form";
import { SimilarFlats } from "@/components/app/similar-flats";
import { ResultsLoading, SimulatorResults } from "@/components/app/simulator-results";

const TITLE = "What would this flat earn?";

export const metadata: Metadata = { title: TITLE };

export default function SimulatePage() {
  return (
    <div className="min-w-0 space-y-6">
      <h1 className="font-display text-2xl md:text-[26px]">{TITLE}</h1>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(20rem,23rem)_minmax(0,1fr)]">
        <Suspense
          fallback={<div className="h-11 rounded-lg border bg-muted" aria-label="Loading flat form" />}
        >
          <FlatForm />
        </Suspense>
        <div className="min-w-0 space-y-6">
          <Suspense fallback={<ResultsLoading />}>
            <SimulatorResults />
          </Suspense>
          <Suspense>
            <SimilarFlats />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
