"use client";

import { useState } from "react";

import { SourceLabel } from "@/components/app/source-label";
import { NotUpdatedBadge } from "@/components/app/update-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Flat } from "@/lib/flat";
import { euro, range, signedEuro } from "@/lib/format";
import type { Prediction } from "@/lib/prediction";
import { cn } from "@/lib/utils";
import { priceSteps, priceSummary, type PriceStep } from "@/lib/why-price";

const TYPICAL = "Typical Tirana flat";
const YOURS = "Your flat";
const changeColour = (euros: number) => (euros < 0 ? "text-destructive" : "text-positive");

function Waterfall({ base, price, steps }: { base: number; price: number; steps: PriceStep[] }) {
  const stops = [base, price, ...steps.map((step) => step.to)];
  const low = Math.min(...stops);
  const span = Math.max(...stops) - low || 1;
  const place = (value: number) => ((value - low) / span) * 100;
  const rows = [
    { name: TYPICAL, text: euro(base), from: base, to: base, colour: "bg-foreground", total: true },
    ...steps.map(({ name, euros, from, to }) => ({
      name,
      text: signedEuro(euros),
      from,
      to,
      colour: euros < 0 ? "bg-destructive" : "bg-positive",
      total: false,
    })),
    { name: YOURS, text: euro(price), from: price, to: price, colour: "bg-foreground", total: true },
  ];
  return (
    <div className="space-y-3 sm:space-y-0">
      {rows.map(({ name, text, from, to, colour, total }, index) => (
        <div
          key={index}
          className={cn(
            "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm sm:h-8 sm:grid-cols-[11rem_minmax(0,1fr)_4rem]",
            total && "font-semibold",
          )}
        >
          <span>{name}</span>
          <span className={cn("text-right tabular-nums sm:order-last", !total && changeColour(to - from))}>
            {text}
          </span>
          {/* The padding keeps a line at either end inside the track. */}
          <span className="col-span-2 h-3 rounded-sm bg-muted px-0.5 sm:col-span-1 sm:h-5">
            <span className="relative block h-full">
              <span
                data-bar={total ? "price" : "step"}
                className={cn("absolute inset-y-0 min-w-0.5", total && "-ml-0.5 w-1", colour)}
                style={{
                  left: `${place(Math.min(from, to))}%`,
                  width: total ? undefined : `${place(Math.max(from, to)) - place(Math.min(from, to))}%`,
                }}
              />
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

function StepTable({ base, price, steps }: { base: number; price: number; steps: PriceStep[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Step</TableHead>
          <TableHead scope="col" className="text-right">
            EUR per night
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow className="font-semibold">
          <TableCell>{TYPICAL}</TableCell>
          <TableCell className="text-right tabular-nums">{euro(base)}</TableCell>
        </TableRow>
        {steps.map(({ name, euros }) => (
          <TableRow key={name}>
            <TableCell className="whitespace-normal">{name}</TableCell>
            <TableCell className={cn("text-right tabular-nums", changeColour(euros))}>
              {signedEuro(euros)}
            </TableCell>
          </TableRow>
        ))}
        <TableRow className="font-semibold">
          <TableCell>{YOURS}</TableCell>
          <TableCell className="text-right tabular-nums">{euro(price)}</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

/** Why the model gives this price: from a typical Tirana flat to this one, one detail at a time. */
export function WhyPrice({
  flat,
  prediction,
  stressed,
}: {
  flat: Flat;
  prediction: Prediction;
  stressed: boolean;
}) {
  const [asTable, setAsTable] = useState(false);
  const { base_rate: base, rate } = prediction;
  const steps = priceSteps(prediction, flat);
  const stops = [base, rate.likely, ...steps.map((step) => step.to)];

  return (
    <section aria-labelledby="why-price" className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="why-price" className="font-display text-2xl">
          Why {euro(rate.likely)}?
        </h2>
        <SourceLabel source="predicted" />
        {prediction.example && <Badge variant="outline">Example data</Badge>}
        <NotUpdatedBadge />
      </div>
      <p className="text-sm text-muted-foreground">
        From the price of a typical Tirana flat to yours, in euros per night. Each step is one detail of your
        flat.
      </p>
      {asTable ? (
        <StepTable base={base} price={rate.likely} steps={steps} />
      ) : (
        <div role="img" aria-label={priceSummary(prediction, flat)}>
          <Waterfall base={base} price={rate.likely} steps={steps} />
        </div>
      )}
      <Button variant="outline" className="min-h-11" onClick={() => setAsTable((shown) => !shown)}>
        {asTable ? "Show as chart" : "Show as table"}
      </Button>
      <div className="space-y-2 text-[12.5px] text-muted-foreground">
        <p>
          The model’s range for your price is {range(rate.low, rate.high, euro)} per night.
          {!asTable &&
            ` The bars run from ${range(Math.min(...stops), Math.max(...stops), euro)}, not from €0.`}
          {stressed && " The stress test does not change this part."}
        </p>
        <p>
          The model learned most of these patterns in other cities, so a step can look odd. It shows how the
          model gets to the price, not what causes it.
        </p>
      </div>
    </section>
  );
}
