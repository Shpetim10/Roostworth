"use client";

import { useState } from "react";

import { FlatNumberField } from "@/components/app/flat-number-field";
import { useMoney } from "@/components/app/flat-provider";
import { NumberCard } from "@/components/app/number-card";
import { RentEstimate } from "@/components/app/rent-estimate";
import { SourceLabel } from "@/components/app/source-label";
import { NotUpdatedBadge } from "@/components/app/update-panel";
import { Badge } from "@/components/ui/badge";
import {
  FINANCE_SETTINGS,
  paybackYears,
  returnOnInvestment,
  type FinanceResult,
  type PaybackResult,
  type SimulatorScenario,
} from "@/lib/finance";
import { moneySchema } from "@/lib/flat";
import { decimal, euro, percent, range } from "@/lib/format";
import type { Prediction } from "@/lib/prediction";

const likely = (value: FinanceResult | PaybackResult): number | null =>
  typeof value === "number" ? value : (value?.likely ?? null);
const moneyText = (value: number) => euro(value, "en", 2);
const returnText = (value: number) => percent(value, "en", 2);

function Difference({ value }: { value: number | null }) {
  if (value === null) return <p>Enter yearly costs and monthly rent to compare the two options.</p>;
  if (value === 0) return <p>Both options leave the same yearly net profit.</p>;
  const amount = Math.abs(value);
  return (
    <p>
      {value > 0 ? "Airbnb" : "A tenant"} leaves{" "}
      <span className="tabular-nums">{amount < 0.01 ? "less than €0.01" : moneyText(amount)}</span> more per
      year at the likely estimate.
    </p>
  );
}

/** Bars are visual only: the labelled values and ranges remain readable without colour. */
function ProfitBars({
  airbnb,
  tenant,
  adjusted,
}: {
  airbnb: FinanceResult;
  tenant: number | null;
  adjusted: boolean;
}) {
  const rows = [
    { name: "Airbnb", result: airbnb, colour: "bg-primary" },
    { name: "Tenant", result: tenant, colour: "bg-highlight" },
  ];
  const values = rows.map(({ result }) => likely(result) ?? 0);
  const signed = values.some((value) => value < 0);
  const maximum = Math.max(...values.map(Math.abs), 1);
  return (
    <div className="space-y-2">
      <dl aria-label="Yearly net profit comparison" className="space-y-5">
        {rows.map(({ name, result, colour }) => {
          const value = likely(result);
          const width = (Math.abs(value ?? 0) / maximum) * (signed ? 50 : 100);
          return (
            <div key={name} className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                <dt className="font-semibold">{name}</dt>
                <dd className="tabular-nums">
                  {value === null ? "Enter the missing inputs" : `${moneyText(value)} / year`}
                </dd>
              </div>
              <div aria-hidden="true" className="relative h-3 overflow-hidden rounded-sm bg-muted">
                {signed && <span className="absolute inset-y-0 left-1/2 z-10 border-l border-foreground" />}
                <span
                  className={`absolute inset-y-0 rounded-sm ${colour}`}
                  style={{
                    width: `${width}%`,
                    left: `${signed ? (value !== null && value < 0 ? 50 - width : 50) : 0}%`,
                  }}
                />
              </div>
              {typeof result === "object" && result !== null && (
                <dd className="text-[12.5px] text-muted-foreground tabular-nums">
                  {adjusted ? "Scenario bounds" : "Range"}: {range(result.low, result.high, moneyText)} / year
                </dd>
              )}
            </div>
          );
        })}
      </dl>
      {signed && (
        <p className="text-[12.5px] text-muted-foreground">
          Zero is at the centre. Losses extend left; profits extend right.
        </p>
      )}
    </div>
  );
}

function InvestmentCard({
  title,
  result,
  payback = false,
  missing,
  adjusted = false,
}: {
  title: string;
  result: FinanceResult | PaybackResult;
  payback?: boolean;
  missing: boolean;
  adjusted?: boolean;
}) {
  const value = likely(result);
  const format = payback ? decimal : returnText;
  const bounds = typeof result === "object" && result !== null ? result : null;
  return (
    <NumberCard
      title={title}
      source="calculated"
      value={value === null ? undefined : format(value)}
      unit={payback ? "years" : "per year"}
      range={
        bounds && bounds.low !== null && bounds.high !== null
          ? (adjusted ? "Scenario bounds: " : "") +
            range(bounds.low, bounds.high, format) +
            (payback ? " years" : " per year")
          : undefined
      }
      empty={
        value === null
          ? missing
            ? "Enter the missing rental inputs to calculate this result."
            : payback
              ? "No meaningful payback at zero or negative yearly profit."
              : "Return is unavailable for these inputs."
          : undefined
      }
    >
      {bounds && (bounds.low === null || bounds.high === null) && (
        <p>
          Low: {bounds.low === null ? "no meaningful payback" : `${decimal(bounds.low)} years`}; high:{" "}
          {bounds.high === null ? "no meaningful payback" : `${decimal(bounds.high)} years`}.
        </p>
      )}
      {bounds && (
        <p>
          {adjusted
            ? "The main value is the adjusted likely estimate; bounds are not a calibrated prediction interval."
            : "The main value is the likely estimate."}
        </p>
      )}
    </NumberCard>
  );
}

export function RentalComparison({
  prediction,
  scenario,
}: {
  prediction: Prediction;
  scenario: SimulatorScenario;
}) {
  const { money, rentSource, setMoney, setReferenceRent } = useMoney();
  const [invalidRent, setInvalidRent] = useState<{ value: number | null; invalid: boolean } | null>(null);
  const rentInvalid = invalidRent?.value === money.ownRent && invalidRent.invalid;
  const hasEnteredRent = rentSource === "entered" && money.ownRent !== null;
  const referenceApplied = rentSource !== "entered";
  const airbnb = scenario.airbnbProfit;
  const tenant = likely(scenario.rentProfit);
  const difference = scenario.profitDifference;
  const threshold = likely(scenario.breakEvenNights);
  const hasPrice = money.purchasePrice !== null && money.purchasePrice > 0;

  return (
    <>
      <section
        aria-labelledby="rental-comparison-title"
        className="min-w-0 space-y-5 rounded-lg border bg-card p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="rental-comparison-title" className="font-display text-2xl">
            Airbnb or a tenant
          </h2>
          {(prediction.example || rentSource === "example-reference") && (
            <Badge variant="outline">Example data</Badge>
          )}
          {scenario.active && <Badge variant="outline">Adjusted scenario</Badge>}
          <NotUpdatedBadge />
        </div>
        <div className="max-w-sm space-y-2">
          <FlatNumberField
            label="Monthly rent (€ / month)"
            value={money.ownRent}
            schema={moneySchema.shape.ownRent}
            nullable
            onValueChange={(ownRent) => {
              setMoney({ ownRent });
            }}
            onValidityChange={(valid) => setInvalidRent({ value: money.ownRent, invalid: !valid })}
            message="Enter €0 or more, or leave this blank."
            helper="The same rent as Own monthly rent in your flat form. Stored only in this browser."
          />
          <SourceLabel source={referenceApplied ? "reference" : "entered"} />
          {rentInvalid && (
            <p className="text-[12.5px] text-muted-foreground">
              Financial results keep the last valid monthly rent while you correct this field.
            </p>
          )}
          {referenceApplied && (
            <p className="text-[12.5px] text-muted-foreground">
              {rentSource === "example-reference" ? "Example reference rent" : "Reference rent"} applied. You
              can edit it above.
              {rentSource === "example-reference" && (
                <Badge variant="outline" className="ml-2">
                  Example data
                </Badge>
              )}
            </p>
          )}
        </div>
        <RentEstimate
          ownRentInvalid={rentInvalid}
          canApply={!hasEnteredRent && !rentInvalid}
          onApply={(answer) => {
            if (!hasEnteredRent && !rentInvalid) setReferenceRent(answer.rent.likely, answer.example);
          }}
        />
        <ProfitBars airbnb={airbnb} tenant={tenant} adjusted={scenario.active} />
        <div aria-live="polite" aria-atomic="true" className="space-y-2 text-sm" data-testid="rental-verdict">
          <Difference value={likely(difference)} />
          <p className="tabular-nums">
            {threshold === null
              ? "Break-even occupancy is unavailable. Enter valid rent, yearly costs and a positive nightly rate."
              : threshold >= 1
                ? "Not even with every night booked."
                : `Airbnb wins only above ${percent(threshold, "en", 2)} of nights booked.`}
          </p>
        </div>
        <SourceLabel source="calculated" />
        <div className="space-y-2 text-[12.5px] text-muted-foreground">
          <p>
            Net profits include {percent(FINANCE_SETTINGS.tax)} tax on income. Tenant profit also allows{" "}
            {percent(FINANCE_SETTINGS.emptyWeeks)} vacancy and{" "}
            {euro(money.ownerCosts ?? FINANCE_SETTINGS.ownerCosts)} / year in owner costs
            {money.ownerCosts === null ? " (default)" : " (you entered)"}.
          </p>
          <p>
            The tax assumption covers private rental investment income, not all accommodation businesses.
            Break-even uses the {scenario.active ? "adjusted " : ""}likely nightly rate. These are estimates,
            not guaranteed earnings.
          </p>
          <p>
            {scenario.active
              ? "Airbnb calculations use an adjusted scenario; its bounds are not calibrated model prediction ranges. "
              : prediction.example
                ? "Airbnb calculations use made-up example income, not a live prediction. "
                : "Airbnb ranges use the model’s income range. "}
            {referenceApplied
              ? "Tenant results use the applied likely reference rent as a single amount, without a tenant financial uncertainty range."
              : "Tenant results use your entered rent; no uncertainty range is available for that input."}
          </p>
        </div>
      </section>
      <section aria-labelledby="investment-title" className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="investment-title" className="font-display text-2xl">
            Is it worth buying?
          </h2>
          {(prediction.example || rentSource === "example-reference") && (
            <Badge variant="outline">Example data</Badge>
          )}
          {scenario.active && <Badge variant="outline">Adjusted scenario</Badge>}
          <NotUpdatedBadge />
        </div>
        {!hasPrice ? (
          <p className="rounded-lg border bg-card p-4 text-sm">
            Enter a purchase price greater than €0 in your flat form to see annual returns and payback.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <InvestmentCard
              title="Airbnb annual return"
              result={scenario.returnOnInvestment}
              missing={airbnb === null}
              adjusted={scenario.active}
            />
            <InvestmentCard
              title="Tenant annual return"
              result={returnOnInvestment(tenant, money.purchasePrice)}
              missing={tenant === null}
            />
            <InvestmentCard
              title="Airbnb payback"
              result={scenario.paybackYears}
              payback
              missing={airbnb === null}
              adjusted={scenario.active}
            />
            <InvestmentCard
              title="Tenant payback"
              result={paybackYears(money.purchasePrice, tenant)}
              payback
              missing={tenant === null}
            />
          </div>
        )}
        <p className="text-[12.5px] text-muted-foreground">
          Returns and payback assume the same yearly profit continues. Airbnb bounds follow its{" "}
          {scenario.active ? "adjusted scenario" : "income range"}; actual outcomes can fall outside them.
        </p>
      </section>
    </>
  );
}
