import type { Metadata } from "next";
import { Suspense } from "react";

import { DecisionCard, DecisionCardLoading } from "@/components/app/decision-card";

const TITLE = "Decision Card";

export const metadata: Metadata = { title: TITLE };

export default function CardPage() {
  return (
    <>
      <h1 className="font-display text-2xl md:text-[26px] print:hidden">{TITLE}</h1>
      <Suspense fallback={<DecisionCardLoading />}>
        <DecisionCard />
      </Suspense>
    </>
  );
}
