import type { Metadata } from "next";
import { Suspense } from "react";

import { FlatForm, FlatFormLoading } from "@/components/app/flat-form";
import { IncomeMap, IncomeMapLoading } from "@/components/app/income-map";

const TITLE = "Where would this flat earn most?";

export const metadata: Metadata = { title: TITLE };

export default function MapPage() {
  return (
    <div className="min-w-0 space-y-6">
      <h1 className="font-display text-2xl md:text-[26px]">{TITLE}</h1>
      <div>
        <Suspense fallback={<FlatFormLoading wide />}>
          <FlatForm wide />
        </Suspense>
      </div>
      <Suspense fallback={<IncomeMapLoading />}>
        <IncomeMap />
      </Suspense>
    </div>
  );
}
