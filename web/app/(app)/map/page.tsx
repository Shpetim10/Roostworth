import { Map as Icon } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { FlatForm } from "@/components/app/flat-form";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";

const TITLE = "Where would this flat earn most?";

export const metadata: Metadata = { title: TITLE };

export default function MapPage() {
  return (
    <div className="min-w-0 space-y-6">
      <h1 className="font-display text-2xl md:text-[26px]">{TITLE}</h1>
      <div>
        <Suspense
          fallback={<div className="h-11 rounded-lg border bg-muted" aria-label="Loading flat form" />}
        >
          <FlatForm wide />
        </Suspense>
      </div>
      <Empty className="min-h-64 border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Icon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle className="text-sm font-semibold">The map of Tirana arrives here</EmptyTitle>
        </EmptyHeader>
      </Empty>
    </div>
  );
}
