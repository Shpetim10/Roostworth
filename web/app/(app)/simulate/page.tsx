import type { Metadata } from "next";
import { Suspense } from "react";

import { FlatForm, FlatFormLoading } from "@/components/app/flat-form";
import { ResultsLoading, SimulatorResults } from "@/components/app/simulator-results";

const TITLE = "What would this flat earn?";

export const metadata: Metadata = { title: TITLE };

export default function SimulatePage() {
  return (
    <div className="min-w-0 space-y-6">
      <h1 className="font-display text-2xl md:text-[26px]">{TITLE}</h1>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(20rem,23rem)_minmax(0,1fr)]">
        <Suspense fallback={<FlatFormLoading />}>
          <FlatForm />
        </Suspense>
        <Suspense fallback={<ResultsLoading />}>
          <SimulatorResults />
        </Suspense>
      </div>
    </div>
  );
}
