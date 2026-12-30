"use client";

import { NumberCard } from "@/components/app/number-card";
import { SourceLabel } from "@/components/app/source-label";
import { FINANCE_SETTINGS } from "@/lib/finance";
import { euro, percent, range } from "@/lib/format";
import { mapRental, rentalWinner, signedEuro, type MapMoney } from "@/lib/map-rental";
import type { Grid } from "@/lib/prediction";

export function MapRentalDetails({ cell, money }: { cell: Grid["cells"][number]; money: MapMoney }) {
  const result = mapRental(cell, money);
  return (
    <section aria-label="Area rental comparison" className="space-y-3">
      <p className="text-sm font-semibold" aria-live="polite">
        {rentalWinner(result.difference?.likely ?? null)}
      </p>
      <NumberCard
        title="Airbnb annual net profit"
        source="calculated"
        unit="EUR per year"
        value={result.airbnb ? euro(result.airbnb.likely) : undefined}
        range={result.airbnb ? range(result.airbnb.low, result.airbnb.high, euro) : undefined}
        empty={!result.airbnb ? "Enter your yearly Airbnb costs to calculate net profit." : undefined}
      >
        <SourceLabel source="predicted" />
        <p>Uses the model&apos;s income range, not gross income as profit.</p>
      </NumberCard>
      <NumberCard
        title="Long-term annual net profit"
        source="calculated"
        unit="EUR per year"
        value={result.tenant !== null ? euro(result.tenant) : undefined}
        empty={result.tenant === null ? "No usable reference rent is available for this area." : undefined}
      >
        <SourceLabel source="reference" />
        {cell.typical_rent !== null && <p>Area reference rent: {euro(cell.typical_rent)} / month.</p>}
        <p>
          Uses this area&apos;s typical rent, not your own rent at another location. Published asking rents,
          not signed contracts.
        </p>
      </NumberCard>
      <NumberCard
        title="Annual net difference"
        source="calculated"
        unit="EUR per year"
        value={result.difference ? signedEuro(result.difference.likely) : undefined}
        range={
          result.difference ? range(result.difference.low, result.difference.high, signedEuro) : undefined
        }
        empty={!result.difference ? "Both a reference rent and yearly Airbnb costs are needed." : undefined}
      >
        <p>Airbnb minus long-term rent. Within ±€100 / year is approximately equal.</p>
        {result.difference && result.difference.low < 0 && result.difference.high > 0 && (
          <p>The income bounds include both strategies winning. The likely comparison is uncertain.</p>
        )}
        <p>Bounds reflect model income only; the map&apos;s reference rent has no supplied interval.</p>
      </NumberCard>
      <div className="space-y-2 rounded-md border p-3 text-[12.5px] text-muted-foreground">
        <SourceLabel source="entered" />
        <p className="tabular-nums">
          Airbnb costs: {money.yearlyCosts === null ? "not entered" : `${euro(money.yearlyCosts)} / year`}.
        </p>
        <SourceLabel source={money.ownerCosts === null ? "calculated" : "entered"} />
        <p className="tabular-nums">
          Owner costs: {euro(money.ownerCosts ?? FINANCE_SETTINGS.ownerCosts)} / year
          {money.ownerCosts === null ? " (project default)" : ""}.
        </p>
        <p>
          {percent(FINANCE_SETTINGS.tax)} income tax; {percent(FINANCE_SETTINGS.emptyWeeks)} vacancy allowance
          for long-term rent. Applies the existing private rental investment-income assumptions.
        </p>
        {result.airbnb && result.tenant !== null && result.airbnb.likely < 0 && result.tenant < 0 && (
          <p>Both estimates are losses; the higher profit means a smaller loss.</p>
        )}
      </div>
    </section>
  );
}
