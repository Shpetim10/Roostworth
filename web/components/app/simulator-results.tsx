"use client";

import { Info, MapPin, RotateCcw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import { Competition } from "@/components/app/competition";
import { useFlat, useMoney } from "@/components/app/flat-provider";
import { LoadingText } from "@/components/app/loading";
import { NumberCard } from "@/components/app/number-card";
import { RentalComparison } from "@/components/app/rental-comparison";
import { SeasonYear } from "@/components/app/season-year";
import { SimilarFlats } from "@/components/app/similar-flats";
import { NO_STRESS, StressTest, StressTestLoading } from "@/components/app/stress-test";
import { NotUpdatedBadge, UpdatePanel } from "@/components/app/update-panel";
import { Upgrades } from "@/components/app/upgrades";
import { WhyPrice } from "@/components/app/why-price";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { useSimulator } from "@/hooks/use-simulator";
import { FINANCE_SETTINGS, simulatorScenario, type StressChanges } from "@/lib/finance";
import type { Flat } from "@/lib/flat";
import { euro, percent, range } from "@/lib/format";
import type { Prediction } from "@/lib/prediction";
import type { UpgradeCosts } from "@/lib/upgrades";

const SURVIVOR_WARNING =
  "Hosts who gave up are missing from this data, so averages look better than they are.";

export function ResultsLoading() {
  return (
    <div className="min-w-0 space-y-6">
      <StressTestLoading />
      <section aria-label="Prediction results" aria-busy="true" className="min-w-0 space-y-4">
        <h2 className="text-sm font-semibold" role="status">
          <LoadingText>Loading prediction…</LoadingText>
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
    </div>
  );
}

/** All results of the Simulator. They change together, once every answer for the newest flat is there. */
export function SimulatorResults() {
  const { flat, pin, linkTo } = useFlat();
  const { prediction, season, segment, similar, retry } = useSimulator(flat, pin);
  const [upgradeCosts, setUpgradeCosts] = useState<UpgradeCosts>({});
  const [stress, setStress] = useState({ key: "", changes: NO_STRESS });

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

  return (
    <div className="min-w-0 space-y-6">
      {prediction.data ? (
        <UpdatePanel state={prediction.state} name="results" onRetry={retry}>
          <SimulatorOutput
            flat={prediction.data.flat}
            prediction={prediction.data.answer}
            updating={prediction.state === "updating"}
            season={(stressed) => (
              <SeasonYear
                answer={season.data?.answer}
                state={season.state}
                onRetry={retry}
                stressed={stressed}
                fitsTheYear={season.key === prediction.key}
              />
            )}
            competition={(stressed) => (
              <Competition
                answer={segment.data?.answer}
                state={segment.state}
                onRetry={retry}
                stressed={stressed}
              />
            )}
            // Another flat starts without the stress test.
            changes={stress.key === prediction.key ? stress.changes : NO_STRESS}
            onChanges={(changes) => setStress({ key: prediction.key!, changes })}
            upgradeCosts={upgradeCosts}
            onUpgradeCosts={setUpgradeCosts}
          />
        </UpdatePanel>
      ) : prediction.state === "failed" ? (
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
          <Button variant="outline" className="mt-4 min-h-11" onClick={retry}>
            <RotateCcw aria-hidden="true" />
            Try again
          </Button>
        </section>
      ) : (
        <ResultsLoading />
      )}
      <SimilarFlats
        pin={similar.data?.pin}
        answer={similar.data?.answer}
        state={similar.state}
        onRetry={retry}
      />
    </div>
  );
}

function SimulatorOutput({
  flat,
  prediction,
  updating,
  season,
  competition,
  changes,
  onChanges,
  upgradeCosts,
  onUpgradeCosts,
}: {
  flat: Flat;
  prediction: Prediction;
  updating: boolean;
  season: (stressed: boolean) => ReactNode;
  competition: (stressed: boolean) => ReactNode;
  changes: StressChanges;
  onChanges: (changes: StressChanges) => void;
  upgradeCosts: UpgradeCosts;
  onUpgradeCosts: (costs: UpgradeCosts) => void;
}) {
  const { money } = useMoney();
  const scenario = simulatorScenario(
    {
      nightlyRate: prediction.rate,
      nightsShare: prediction.nights,
      income: prediction.income,
      yearlyCosts: money.yearlyCosts,
      purchasePrice: money.purchasePrice,
      monthlyRent: money.ownRent,
      ownerCosts: money.ownerCosts,
    },
    changes,
  );
  const profit = scenario.airbnbProfit;
  const profitRange = typeof profit === "object" && profit !== null ? profit : null;
  const rate = typeof scenario.nightlyRate === "object" ? scenario.nightlyRate : null;
  const nights = typeof scenario.nightsShare === "object" ? scenario.nightsShare : null;
  const income = typeof scenario.income === "object" ? scenario.income : null;
  const adjustedRange = scenario.active ? "Scenario bounds: " : "";
  const area = prediction.area;

  return (
    <div className="min-w-0 space-y-6">
      <StressTest changes={changes} onChange={onChanges} />
      <section aria-label="Prediction results" aria-busy={updating} className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
          <h2 className="font-semibold">
            {prediction.example ? "Example prediction" : "Prediction for your flat"}
          </h2>
          {prediction.example && <Badge variant="outline">Example data</Badge>}
          {scenario.active && <Badge variant="outline">Adjusted scenario</Badge>}
          {updating && <LoadingText>Updating…</LoadingText>}
          <NotUpdatedBadge />
        </div>
        {prediction.example && (
          <p className="rounded-lg border bg-muted p-3 text-[12.5px] text-muted-foreground">
            These are made-up example values, not a live prediction for your flat. Any calculated profit below{" "}
            {scenario.active
              ? "uses an adjusted scenario from these example prices and bookings."
              : "uses this example income."}
          </p>
        )}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <NumberCard
            title="Price per night"
            value={rate ? euro(rate.likely) : undefined}
            unit="EUR per night"
            range={rate ? adjustedRange + range(rate.low, rate.high, euro) : undefined}
            source={scenario.active ? "calculated" : "predicted"}
            empty={!rate ? "Adjusted nightly price is unavailable for these inputs." : undefined}
          />
          <NumberCard
            title="Nights booked"
            value={nights ? percent(nights.likely) : undefined}
            unit="of the year"
            range={nights ? adjustedRange + range(nights.low, nights.high, percent) : undefined}
            source={scenario.active ? "calculated" : "predicted"}
            empty={!nights ? "Adjusted bookings are unavailable for these inputs." : undefined}
          />
          <NumberCard
            title="Yearly income"
            value={income ? euro(income.likely) : undefined}
            unit="EUR per year"
            range={income ? adjustedRange + range(income.low, income.high, euro) : undefined}
            source={scenario.active ? "calculated" : "predicted"}
            empty={!income ? "Adjusted income is unavailable for these inputs." : undefined}
          >
            <p>Before tax and costs. Cleaning fees are excluded.</p>
            <p>{SURVIVOR_WARNING}</p>
          </NumberCard>
          <NumberCard
            title="Yearly profit"
            value={profitRange ? euro(profitRange.likely) : undefined}
            unit="EUR per year"
            range={profitRange ? adjustedRange + range(profitRange.low, profitRange.high, euro) : undefined}
            source="calculated"
            empty={
              !profitRange
                ? money.yearlyCosts === null
                  ? "Enter your yearly costs in the flat form to calculate profit."
                  : "Profit cannot be calculated from these inputs. Check your yearly costs."
                : undefined
            }
          >
            {scenario.active && typeof scenario.yearlyCosts === "number" && (
              <p>
                Adjusted yearly costs:{" "}
                <span className="tabular-nums">{euro(scenario.yearlyCosts, "en", 2)} / year</span>.
              </p>
            )}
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
            <span>
              {scenario.active
                ? "Scenario bounds are arithmetic combinations, not calibrated model prediction ranges. Reset restores the original prediction."
                : "Ranges express uncertainty. Real results can fall outside them."}
            </span>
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
      <RentalComparison prediction={prediction} scenario={scenario} />
      {season(scenario.active)}
      <WhyPrice flat={flat} prediction={prediction} stressed={scenario.active} />
      <Upgrades
        prediction={prediction}
        stressed={scenario.active}
        costs={upgradeCosts}
        onCosts={onUpgradeCosts}
      />
      {competition(scenario.active)}
    </div>
  );
}
