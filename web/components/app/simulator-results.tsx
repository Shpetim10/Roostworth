"use client";

import { Info, MapPin, RotateCcw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { useFlat, useMoney } from "@/components/app/flat-provider";
import { NumberCard } from "@/components/app/number-card";
import { RentalComparison } from "@/components/app/rental-comparison";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { FINANCE_SETTINGS, profitFromIncome } from "@/lib/finance";
import { euro, percent, range } from "@/lib/format";
import { fetchPrediction, type Prediction } from "@/lib/prediction";

const SURVIVOR_WARNING =
  "Hosts who gave up are missing from this data, so averages look better than they are.";

type Result = { key: string; data: Prediction; error?: never } | { key: string; error: true; data?: never };

export function ResultsLoading() {
  return (
    <section aria-label="Prediction results" aria-busy="true" className="min-w-0 space-y-4">
      <h2 className="text-sm font-semibold" role="status">
        Loading prediction…
      </h2>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <NumberCard title="Price per night" unit="EUR per night" source="predicted" />
        <NumberCard title="Nights booked" unit="of the year" source="predicted" />
        <NumberCard title="Yearly income" unit="EUR per year" source="predicted">
          <p>Cleaning fees are excluded.</p>
          <p>{SURVIVOR_WARNING}</p>
        </NumberCard>
        <NumberCard title="Yearly profit" unit="EUR per year" source="calculated" />
      </div>
    </section>
  );
}

export function SimulatorResults() {
  const { flat, pin, linkTo } = useFlat();
  const { money } = useMoney();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  // Explicitly select public inputs. Money is never part of the request or its identity.
  const body = pin ? JSON.stringify({ flat, pin }) : null;
  const key = `${attempt}:${body}`;

  useEffect(() => {
    if (!body) return;
    const controller = new AbortController();
    // Coalesce rapid form changes; never retain results for different inputs while waiting.
    const timer = window.setTimeout(() => {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]);
      fetchPrediction(body, signal).then(
        (data) => {
          if (!controller.signal.aborted) setResult({ key, data });
        },
        () => {
          if (!controller.signal.aborted) setResult({ key, error: true });
        },
      );
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [body, key]);

  if (!pin)
    return (
      <section aria-labelledby="choose-location" className="rounded-lg border bg-card p-6 text-sm">
        <MapPin aria-hidden="true" className="mb-3 size-5 text-muted-foreground" />
        <h2 id="choose-location" className="font-semibold">
          Choose a location first
        </h2>
        <p className="mt-2 text-muted-foreground">
          Select a location on the map to predict this flat’s price, nights and income.
        </p>
        <Link href={linkTo("/map")} className={buttonVariants({ className: "mt-4 min-h-11" })}>
          Choose on map
        </Link>
      </section>
    );

  if (result?.key !== key) return <ResultsLoading />;
  if (result.error)
    return (
      <section aria-labelledby="prediction-failed" className="rounded-lg border bg-card p-6 text-sm">
        <div role="alert">
          <TriangleAlert aria-hidden="true" className="mb-3 size-5 text-muted-foreground" />
          <h2 id="prediction-failed" className="font-semibold">
            Prediction unavailable
          </h2>
          <p className="mt-2 text-muted-foreground">
            Check that the local prediction service is running, then try again. Your flat details are saved.
          </p>
        </div>
        <Button variant="outline" className="mt-4 min-h-11" onClick={() => setAttempt((value) => value + 1)}>
          <RotateCcw aria-hidden="true" />
          Try again
        </Button>
      </section>
    );

  const prediction = result.data;
  const profit = profitFromIncome(prediction.income, money.yearlyCosts);
  const profitRange = typeof profit === "object" && profit !== null ? profit : null;
  const area = prediction.area;

  return (
    <div className="min-w-0 space-y-6">
      <section aria-label="Prediction results" className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
          <h2 className="font-semibold">
            {prediction.example ? "Example prediction" : "Prediction for your flat"}
          </h2>
          {prediction.example && <Badge variant="outline">Example data</Badge>}
        </div>
        {prediction.example && (
          <p className="rounded-lg border bg-muted p-3 text-[12.5px] text-muted-foreground">
            These are made-up example values, not a live prediction for your flat. Any calculated profit below
            uses this example income.
          </p>
        )}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <NumberCard
            title="Price per night"
            value={euro(prediction.rate.likely)}
            unit="EUR per night"
            range={range(prediction.rate.low, prediction.rate.high, euro)}
            source="predicted"
          />
          <NumberCard
            title="Nights booked"
            value={percent(prediction.nights.likely)}
            unit="of the year"
            range={range(prediction.nights.low, prediction.nights.high, percent)}
            source="predicted"
          />
          <NumberCard
            title="Yearly income"
            value={euro(prediction.income.likely)}
            unit="EUR per year"
            range={range(prediction.income.low, prediction.income.high, euro)}
            source="predicted"
          >
            <p>Before tax and costs. Cleaning fees are excluded.</p>
            <p>{SURVIVOR_WARNING}</p>
          </NumberCard>
          <NumberCard
            title="Yearly profit"
            value={profitRange ? euro(profitRange.likely) : undefined}
            unit="EUR per year"
            range={profitRange ? range(profitRange.low, profitRange.high, euro) : undefined}
            source="calculated"
            empty={
              !profitRange
                ? money.yearlyCosts === null
                  ? "Enter your yearly costs in the flat form to calculate profit."
                  : "Profit cannot be calculated from these inputs. Check your yearly costs."
                : undefined
            }
          >
            <p>
              After {percent(FINANCE_SETTINGS.tax)} tax on income and your yearly costs. The tax assumption
              covers private rental investment income, not all accommodation businesses.
            </p>
          </NumberCard>
        </div>
        <aside
          aria-label="Prediction context"
          className="space-y-3 rounded-lg border bg-muted p-4 text-[12.5px] text-muted-foreground"
        >
          <p className="flex items-start gap-2">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>Ranges express uncertainty. Real results can fall outside them.</span>
          </p>
          <p>
            <span className="tabular-nums">{area.evidence}</span> real listings within 1 km. Typical price
            error in this {area.distance_zone} zone:{" "}
            <span className="tabular-nums">{percent(area.typical_error, "en", 1)}</span>; Tirana overall:{" "}
            <span className="tabular-nums">{percent(area.typical_error_city, "en", 1)}</span>.
          </p>
          {area.uncertain && (
            <p className="flex items-start gap-2">
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>Few real listings are nearby. This prediction is less certain.</span>
            </p>
          )}
          {area.typical_error > area.typical_error_city && (
            <p>
              Price error in this area is higher than the Tirana average. Treat the prediction with extra
              caution.
            </p>
          )}
          <p className="break-words">
            {prediction.example ? "Example" : "Model"} version: {prediction.model_version}. Data through{" "}
            <time dateTime={prediction.data_date}>{prediction.data_date}</time>.
          </p>
        </aside>
      </section>
      <RentalComparison prediction={prediction} />
    </div>
  );
}
