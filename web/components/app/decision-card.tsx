"use client";

import { MapPin, RotateCcw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { CardActions } from "@/components/app/card-actions";
import { useFlat, useMoney } from "@/components/app/flat-provider";
import { LoadingText, Placeholder } from "@/components/app/loading";
import { type Source, SourceLabel } from "@/components/app/source-label";
import { NO_STRESS } from "@/components/app/stress-test";
import { Wordmark } from "@/components/app/wordmark";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { useSimulator } from "@/hooks/use-simulator";
import { describeBreakEven, describeDate, describeDifference, describePayback, listWords } from "@/lib/card";
import { FINANCE_SETTINGS, likely, paybackYears, simulatorScenario } from "@/lib/finance";
import { AMENITY_LABELS, describeSize, type Flat, type Pin } from "@/lib/flat";
import { count, decimal, euro, percent, range } from "@/lib/format";
import type { Prediction, Season, Segment } from "@/lib/prediction";
import { ZONES } from "@/lib/report";
import { findRisks } from "@/lib/risks";
import { describeSummer } from "@/lib/season";

const SHEET = "mx-auto w-full max-w-3xl rounded-lg border bg-card p-4 text-sm text-card-foreground sm:p-6";
/** One A4 page. Smaller letters, and source labels without a frame, leave room for the longest card. */
const PAPER = [
  "print:[page:card] print:max-w-none print:rounded-none print:border-0 print:px-[12mm] print:py-[10mm]",
  "print:space-y-2.5 print:text-[9.5pt] print:leading-[1.4]",
  "print:[&_[data-slot=badge]]:h-auto print:[&_[data-slot=badge]]:border-0 print:[&_[data-slot=badge]]:p-0",
  "print:[&_[data-slot=badge]]:align-middle print:[&_[data-slot=badge]]:text-[8pt] print:[&_[data-slot=badge]]:leading-none print:[&_[data-slot=badge]]:text-primary",
].join(" ");
const PART = "border-t pt-3.5 print:pt-2.5";
const SMALL = "text-[12.5px] text-muted-foreground print:text-[8.5pt]";

export function DecisionCardLoading() {
  return (
    <div className={`${SHEET} space-y-6`} aria-busy="true">
      <p role="status">
        <LoadingText>Loading the card…</LoadingText>
      </p>
      <Placeholder className="h-16" />
      <Placeholder className="h-9 max-w-md" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Placeholder className="h-56" />
        <Placeholder className="h-56" />
      </div>
      <Placeholder className="h-32" />
    </div>
  );
}

/** One page about one flat, for a viewing or a bank. It holds only answers to the flat in the address. */
export function DecisionCard() {
  const { flat, pin, linkTo } = useFlat();
  const { prediction, season, segment, retry } = useSimulator(flat, pin);

  if (!pin)
    return (
      <section aria-labelledby="choose-location" className={SHEET}>
        <MapPin aria-hidden="true" className="mb-3 size-5 text-muted-foreground" />
        <h2 id="choose-location" className="font-semibold">
          Choose a location first
        </h2>
        <p className="mt-2 text-muted-foreground">The card needs to know where the flat stands.</p>
        <Link href={linkTo("/map")} className={buttonVariants({ className: "mt-4 min-h-11" })}>
          Choose on map
        </Link>
      </section>
    );

  // On paper nobody can see that a figure belongs to an earlier flat, so older answers are never shown.
  if (prediction.state === "failed")
    return (
      <section aria-labelledby="card-failed" className={SHEET}>
        <div role="alert">
          <TriangleAlert aria-hidden="true" className="mb-3 size-5 text-muted-foreground" />
          <h2 id="card-failed" className="font-semibold">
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
    );
  if (!prediction.data || prediction.state !== "current") return <DecisionCardLoading />;

  const partFailed = season.state === "failed" || segment.state === "failed";
  // A card with empty places is not printed.
  const complete = [season, segment].every(({ state }) => state === "current" || state === "failed");
  return (
    <>
      <CardActions ready={complete} />
      {partFailed && (
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4 text-sm print:hidden">
          <p role="alert" className="flex min-w-0 flex-1 basis-60 items-start gap-2">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />A
            part of the card is missing. Check that the local prediction service is running.
          </p>
          <Button variant="outline" className="min-h-11" onClick={retry}>
            <RotateCcw aria-hidden="true" />
            Load it again
          </Button>
        </div>
      )}
      <Sheet
        flat={flat}
        pin={pin}
        prediction={prediction.data.answer}
        season={season.state === "current" ? season.data?.answer : undefined}
        segment={segment.state === "current" ? segment.data?.answer : undefined}
        loading={{ season: season.state !== "failed", segment: segment.state !== "failed" }}
      />
    </>
  );
}

function Sheet({
  flat,
  pin,
  prediction,
  season,
  segment,
  loading,
}: {
  flat: Flat;
  pin: Pin;
  prediction: Prediction;
  season: Season | undefined;
  segment: Segment | undefined;
  loading: { season: boolean; segment: boolean };
}) {
  const { linkTo } = useFlat();
  const { money, rentSource, rentRange } = useMoney();
  const { rate, nights, area } = prediction;
  const scenario = simulatorScenario(
    {
      nightlyRate: rate,
      nightsShare: nights,
      income: prediction.income,
      yearlyCosts: money.yearlyCosts,
      purchasePrice: money.purchasePrice,
      monthlyRent: rentRange ?? money.ownRent,
      ownerCosts: money.ownerCosts,
    },
    NO_STRESS,
  );
  const { airbnbProfit, rentProfit: tenantProfit } = scenario;
  const difference = describeDifference(scenario.profitDifference);
  const breakEven = describeBreakEven(scenario.breakEvenNights);
  const risks = findRisks({
    airbnbProfit: likely(airbnbProfit),
    tenantProfit: likely(tenantProfit),
    purchasePrice: money.purchasePrice,
    nights: nights.likely,
    breakEvenNights: likely(scenario.breakEvenNights),
    area,
  });
  const missing = [
    !money.purchasePrice && "the purchase price",
    money.yearlyCosts === null && "the yearly costs of Airbnb",
    money.ownRent === null && "the monthly rent",
  ].filter((name) => name !== false);
  const example =
    prediction.example || season?.example || segment?.example || rentSource === "example-reference";

  return (
    <article aria-label="Decision Card" className={`${SHEET} ${PAPER} space-y-3.5`}>
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="flex items-center gap-3">
          <Wordmark />
          {/* On the screen, this is the title of the page. */}
          <span className="hidden border-l pl-3 font-display text-xl leading-none print:inline">
            Decision Card
          </span>
        </div>
        <p className={`${SMALL} sm:text-right`}>
          Data through <time dateTime={prediction.data_date}>{describeDate(prediction.data_date)}</time>
          <br />
          Model version <span className="break-all">{prediction.model_version}</span>
        </p>
      </header>

      {example && (
        <p className="rounded-lg border bg-muted px-3 py-2 text-[12.5px] print:py-1 print:text-[8.5pt]">
          <Badge variant="outline">Example data</Badge> This card holds made-up values, not a prediction for
          this flat.
        </p>
      )}

      <section aria-labelledby="card-flat" className="space-y-1.5">
        <Heading id="card-flat" source="entered">
          {describeSize(flat)}
        </Heading>
        <p>
          {[
            `${count(flat.beds)} ${flat.beds === 1 ? "bed" : "beds"}`,
            `${decimal(flat.baths, "en", flat.baths % 1 ? 1 : 0)} ${flat.baths === 1 ? "bath" : "baths"}`,
            flat.min_nights !== null &&
              `stays from ${flat.min_nights} ${flat.min_nights === 1 ? "night" : "nights"}`,
            flat.cleaning_fee !== null && `cleaning fee ${euro(flat.cleaning_fee)} per stay`,
            money.purchasePrice && `purchase price ${euro(money.purchasePrice)}`,
            `at ${pin.lat.toFixed(4)}, ${pin.lng.toFixed(4)}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p className={SMALL}>
          {flat.amenities.map((amenity) => AMENITY_LABELS[amenity]).join(", ") || "No amenities selected"}
        </p>
        <p>
          Area: {area.distance_zone} zone,{" "}
          {ZONES[area.distance_zone].replace(/^./, (first) => first.toLowerCase())}, with{" "}
          {count(area.evidence)} real {area.evidence === 1 ? "flat" : "flats"} within 1 km{" "}
          <Label source="real" example={prediction.example} />
        </p>
      </section>

      <section aria-labelledby="card-result" className={`${PART} space-y-3 print:space-y-2`}>
        <div>
          <Heading id="card-result" source={difference ? "calculated" : undefined} large>
            {difference?.text ?? "No result yet"}
          </Heading>
          {difference?.range && <p className={`${SMALL} tabular-nums`}>Range: {difference.range}</p>}
        </div>
        {missing.length > 0 && (
          <p className="rounded-lg border bg-muted px-3 py-2 print:py-1">
            Missing: {listWords(missing)}. Without {missing.length === 1 ? "it" : "them"}, some results and
            warnings are left out.{" "}
            <Link
              href={linkTo("/simulate")}
              className="font-medium underline underline-offset-4 print:hidden"
            >
              Add in the Simulator
            </Link>
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Option
            title="Airbnb"
            profit={airbnbProfit}
            payback={
              money.purchasePrice && airbnbProfit !== null
                ? describePayback(scenario.paybackYears)
                : undefined
            }
          >
            <Line source="predicted">
              {euro(rate.likely)} per night ({range(rate.low, rate.high, euro)}), {percent(nights.likely)} of
              nights booked ({range(nights.low, nights.high, percent)})
            </Line>
            {money.yearlyCosts !== null && (
              <Line source="entered">{euro(money.yearlyCosts)} costs a year</Line>
            )}
          </Option>
          <Option
            title="Tenant"
            profit={tenantProfit}
            payback={
              money.purchasePrice && tenantProfit !== null
                ? describePayback(paybackYears(money.purchasePrice, tenantProfit))
                : undefined
            }
          >
            {money.ownRent !== null && (
              <Line source={rentSource === "entered" ? "entered" : "reference"}>
                {euro(money.ownRent)} rent a month
                {rentRange && ` (${range(rentRange.low, rentRange.high, euro)})`}
              </Line>
            )}
          </Option>
        </div>
        {breakEven && (
          <p className="tabular-nums">
            <span className="font-semibold">Break-even:</span> {breakEven.text}
            {breakEven.range && ` (${breakEven.range})`} <SourceLabel source="calculated" />
          </p>
        )}
      </section>

      <section aria-labelledby="card-risks" className={`${PART} space-y-2 print:space-y-1.5`}>
        <Heading id="card-risks">What could go wrong</Heading>
        {risks.length > 0 ? (
          <ul className="space-y-2 print:space-y-1">
            {risks.map(({ name, text, source }) => (
              <li key={name} className="flex items-start gap-2">
                <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>
                  {text} <Label source={source} example={source === "real" && prediction.example} />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            {missing.length > 0
              ? "No warning so far. Those about money need the missing numbers."
              : "None of our warnings applies. The estimates can still be wrong."}
          </p>
        )}
      </section>

      <div className={`${PART} grid gap-5 sm:grid-cols-2`}>
        <section aria-labelledby="card-rhythm" className="space-y-1.5">
          <Heading id="card-rhythm">Rhythm of the year</Heading>
          {season ? (
            <p>
              {describeSummer(season.usual_summer)} <Label source="real" example={season.example} />
            </p>
          ) : (
            <NoAnswer loading={loading.season} />
          )}
        </section>
        <section aria-labelledby="card-group" className="space-y-1.5">
          <Heading id="card-group">You compete in</Heading>
          {segment ? (
            <p>
              <span className="font-semibold">{segment.name}.</span> Typical price of this group in Tirana:{" "}
              {euro(segment.typical_rate)} per night <Label source="real" example={segment.example} />
            </p>
          ) : (
            <NoAnswer loading={loading.segment} />
          )}
        </section>
      </div>

      {/* Task 70 writes the summary here. */}
      <section aria-labelledby="card-words" className={`${PART} min-h-24 print:hidden`}>
        <Heading id="card-words">In plain words</Heading>
        <p className={SMALL}>A short summary arrives here</p>
      </section>

      <footer className={`${PART} ${SMALL} space-y-1`}>
        <p className="font-semibold text-foreground">Estimates, not financial advice.</p>
        <p>
          Yearly profits after {percent(FINANCE_SETTINGS.tax)} tax and costs, in whole euros. With a tenant,{" "}
          {percent(FINANCE_SETTINGS.emptyWeeks)} of the year is empty and the owner pays{" "}
          {euro(money.ownerCosts ?? FINANCE_SETTINGS.ownerCosts)} a year
          {money.ownerCosts === null ? ", our assumption" : ", as you entered"}. The tax covers private
          rentals, not every accommodation business. Hosts who gave up are missing from the data, so averages
          look better than they are. Real results can fall outside the ranges.
        </p>
      </footer>
    </article>
  );
}

function Heading({
  id,
  source,
  large = false,
  children,
}: {
  id: string;
  source?: Source;
  large?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <h2
        id={id}
        className={
          large ? "font-display text-2xl print:text-[17pt]" : "text-base font-semibold print:text-[11pt]"
        }
      >
        {children}
      </h2>
      {source && <SourceLabel source={source} />}
    </div>
  );
}

/** Made-up figures are never called real. */
function Label({ source, example }: { source: Source; example: boolean }) {
  return example ? <Badge variant="outline">Example data</Badge> : <SourceLabel source={source} />;
}

function Line({ source, children }: { source: Source; children: ReactNode }) {
  return (
    <p className="tabular-nums">
      {children} <SourceLabel source={source} />
    </p>
  );
}

function NoAnswer({ loading }: { loading: boolean }) {
  return loading ? <Placeholder className="h-16" /> : <p className={SMALL}>Not available</p>;
}

/** One of the two ways to rent out the flat. */
function Option({
  title,
  profit,
  payback,
  children,
}: {
  title: string;
  profit: ReturnType<typeof simulatorScenario>["airbnbProfit"];
  payback?: ReturnType<typeof describePayback>;
  children: ReactNode;
}) {
  const value = likely(profit);
  return (
    <section aria-label={title} className="space-y-2.5 rounded-lg border p-4 print:space-y-1.5 print:p-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="font-semibold">{title}</h3>
        {value !== null && <SourceLabel source="calculated" />}
      </div>
      {value === null ? (
        <p className="text-muted-foreground">No profit without the missing numbers</p>
      ) : (
        <div className="space-y-1">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-[28px] leading-tight font-semibold tabular-nums print:text-[19pt]">
              {euro(value)}
            </span>
            <span className="text-muted-foreground">profit a year</span>
          </p>
          {typeof profit === "object" && profit !== null && (
            <p className={`${SMALL} tabular-nums`}>{range(profit.low, profit.high, euro)}</p>
          )}
          {payback && (
            <p className="tabular-nums">
              Payback: <span className="font-semibold">{payback.text}</span>
              {payback.range && <span className="text-muted-foreground"> ({payback.range})</span>}
            </p>
          )}
        </div>
      )}
      {children}
    </section>
  );
}
