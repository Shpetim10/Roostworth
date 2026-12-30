"use client";

import { TriangleAlert } from "lucide-react";

import { NumberCard } from "@/components/app/number-card";
import { SourceLabel } from "@/components/app/source-label";
import { Badge } from "@/components/ui/badge";
import { ownRentAnalysis, type RentComparison } from "@/lib/finance";
import { decimal, euro, range } from "@/lib/format";
import { ordinaryRentAreas } from "@/lib/own-rent";
import type { RentAnswer } from "@/lib/rent-estimate";

const messages: Record<RentComparison, string> = {
  below_estimate: "You may be leaving money on the table.",
  within_estimate: "In line with similar flats.",
  high_but_possible: "High, but possible.",
  above_range: "Likely overpriced here.",
};
const moneyText = (value: number) => euro(value, "en", 2);

export function OwnRentAnalysis({
  ownRent,
  answer,
  invalid,
}: {
  ownRent: number | null;
  answer: RentAnswer | null;
  invalid: boolean;
}) {
  const analysis = !invalid ? ownRentAnalysis(ownRent, answer?.rent) : null;
  const areas =
    analysis?.category === "above_range" && answer && ownRent !== null
      ? ordinaryRentAreas(ownRent, answer.other_clusters)
      : [];
  return (
    <div className="min-w-0 space-y-4 text-sm">
      <p className="text-[12.5px] text-muted-foreground">
        Uses the monthly rent above. Your entered price takes priority over the reference estimate.
      </p>
      {answer?.example && (
        <div className="space-y-2">
          <Badge variant="outline">Example data</Badge>
          <p className="text-[12.5px] text-muted-foreground">
            These reference values and area names are made-up example data, not real rental evidence.
          </p>
        </div>
      )}
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <NumberCard
          title="Your monthly rent"
          value={ownRent !== null && !invalid ? moneyText(ownRent) : undefined}
          unit="EUR / month"
          source="entered"
          empty={
            invalid
              ? "Correct the invalid monthly rent above to compare your price."
              : ownRent === null
                ? "Enter your own monthly rent above, including €0 if applicable."
                : undefined
          }
        />
        <NumberCard
          title="Reference monthly rent"
          value={answer ? moneyText(answer.rent.likely) : undefined}
          range={answer ? `${range(answer.rent.low, answer.rent.high, moneyText)} / month` : undefined}
          unit="EUR / month"
          source="reference"
          empty={!answer ? "Get a current reference estimate before comparing prices." : undefined}
        >
          {answer && (
            <p>
              Cluster {answer.cluster}. Reference data: {answer.data_date}.
            </p>
          )}
        </NumberCard>
      </div>
      <div aria-live="polite" aria-atomic="true" className="space-y-3" data-testid="own-rent-verdict">
        {analysis ? (
          <>
            <p
              className={`flex items-start gap-2 font-semibold ${analysis.category === "within_estimate" ? "text-positive" : analysis.category === "above_range" ? "text-destructive" : "text-foreground"}`}
            >
              {analysis.category === "above_range" && (
                <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              )}
              {messages[analysis.category]}
            </p>
            <SourceLabel source="calculated" />
            {analysis.category === "below_estimate" && (
              <p className="tabular-nums">
                {analysis.yearlyDifference === null
                  ? "The yearly difference is unavailable for this amount."
                  : `Potential yearly asking-rent difference: ${moneyText(analysis.yearlyDifference)} / year.`}{" "}
                Before tax, costs and empty periods; assumes twelve occupied months, not a promised gain.
              </p>
            )}
            {analysis.category === "above_range" && (
              <p className="break-words">
                {areas.length
                  ? `${answer?.example ? "Example areas" : "Areas"} where this price is in line with the reference: ${areas.join(", ")}.`
                  : "No area in the returned reference data has this price in line with its estimate."}{" "}
                In line means within 10% of that area&apos;s estimate and inside its reference range.
              </p>
            )}
            {analysis.extraEmptyMonths !== null && (
              <p className="tabular-nums">
                The extra stops paying off after {decimal(analysis.extraEmptyMonths, "en", 1)} more empty
                months a year.
              </p>
            )}
          </>
        ) : answer && ownRent !== null && !invalid ? (
          <p>No usable reference estimate is available for this comparison.</p>
        ) : null}
      </div>
    </div>
  );
}
