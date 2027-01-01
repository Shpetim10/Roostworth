import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { AccuracyLoading, AccuracyReport, AccuracyUnavailable } from "@/components/app/accuracy-report";
import { loadAccuracy } from "@/lib/model-report.server";

const TITLE = "How accurate is it?";

export const metadata: Metadata = { title: TITLE };

async function ReportContent() {
  await io();
  const state = await loadAccuracy();
  return state.status === "ready" ? (
    <AccuracyReport report={state.report} failures={state.failures} />
  ) : (
    <AccuracyUnavailable status={state.status} />
  );
}

export default function ModelPage() {
  return (
    <div className="min-w-0 space-y-6 [contain:inline-size]">
      <h1 className="font-display text-2xl md:text-[26px]">{TITLE}</h1>
      <Suspense fallback={<AccuracyLoading />}>
        <ReportContent />
      </Suspense>
    </div>
  );
}
