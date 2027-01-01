import type { Metadata } from "next";

import { Accuracy } from "@/components/app/accuracy";
import { readResults } from "@/lib/report-files";

const TITLE = "How accurate is it?";

export const metadata: Metadata = { title: TITLE };

export default function ModelPage() {
  return (
    <>
      <h1 className="font-display text-2xl md:text-[26px]">{TITLE}</h1>
      <Accuracy results={readResults()} />
    </>
  );
}
