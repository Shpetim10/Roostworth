import { Info, TriangleAlert } from "lucide-react";

import { AccuracyComparison } from "@/components/app/accuracy-comparison";
import { AccuracyFailures } from "@/components/app/accuracy-failures";
import { NumberCard } from "@/components/app/number-card";
import { SourceLabel } from "@/components/app/source-label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { count } from "@/lib/format";
import {
  gainMeaning,
  interval,
  points,
  preciseEuro,
  precisePercent,
  ZONE_NAMES,
  ZONE_ORDER,
  type FailureNote,
  type ModelReport,
} from "@/lib/model-report";
import type { AccuracyState } from "@/lib/model-report.server";

export function AccuracyLoading() {
  return (
    <section aria-label="Accuracy report" aria-busy="true" className="space-y-6">
      <p role="status" className="text-sm text-muted-foreground">
        Loading the final evaluation report…
      </p>
      <Skeleton className="h-96 w-full rounded-lg" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((key) => (
          <Skeleton key={key} className="h-40 rounded-lg" />
        ))}
      </div>
    </section>
  );
}

export function AccuracyUnavailable({ status }: { status: Exclude<AccuracyState["status"], "ready"> }) {
  const description = {
    missing: "The saved final evaluation report is missing from this checkout.",
    malformed: "The saved report could not be validated against the existing evaluation contract.",
    unavailable: "The saved final evaluation report could not be read on this computer.",
  }[status];
  return (
    <section
      aria-labelledby="accuracy-unavailable"
      className="space-y-3 rounded-lg border bg-card p-6 text-sm"
    >
      <TriangleAlert aria-hidden="true" className="size-5 text-muted-foreground" />
      <h2 id="accuracy-unavailable" className="font-semibold">
        Accuracy report unavailable
      </h2>
      <p role="status" className="text-muted-foreground">
        {description} Restore the verified report from the completed final test, then reload this page.
      </p>
      <p className="text-[12.5px] text-muted-foreground">
        No replacement metrics are shown. This page does not train models or run the final test.
      </p>
    </section>
  );
}

function SuspiciousCalendars({ report }: { report: ModelReport }) {
  const result = report.suspicious_calendars;
  return (
    <section
      aria-labelledby="suspicious-calendars"
      className="min-w-0 space-y-4 rounded-lg border bg-card p-4 sm:p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="suspicious-calendars" className="text-sm font-semibold">
          Could blocked nights affect the results?
        </h2>
        <SourceLabel source="calculated" />
      </header>
      <p className="text-sm">
        <span className="font-semibold tabular-nums">
          {count(result.flagged)} of {count(result.flats)} flagged
        </span>{" "}
        in the tuning half, used to adapt the model before the final test.
      </p>
      <p className="text-[12.5px] text-muted-foreground">
        The fixed rule flags calendars with very high bookings and few reviews, where owner-blocked nights
        might look booked.
      </p>
      <Table>
        <caption className="sr-only">
          Task 54 tuning errors, with and without flagged flats. These are not final-test scores.
        </caption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Average error</TableHead>
            <TableHead scope="col" className="text-right whitespace-normal">
              All flats
            </TableHead>
            <TableHead scope="col" className="text-right whitespace-normal">
              Without flagged
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {[
            {
              name: "Price (%)",
              all: precisePercent(result.all_flats.rate_share),
              without: precisePercent(result.without_flagged.rate_share),
            },
            {
              name: "Price (EUR / night)",
              all: preciseEuro(result.all_flats.rate_eur),
              without: preciseEuro(result.without_flagged.rate_eur),
            },
            {
              name: "Nights (pp)",
              all: points(result.all_flats.nights),
              without: points(result.without_flagged.nights),
            },
          ].map((row) => (
            <TableRow key={row.name}>
              <TableCell className="whitespace-normal">{row.name}</TableCell>
              <TableCell className="text-right tabular-nums">{row.all}</TableCell>
              <TableCell className="text-right tabular-nums">{row.without}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="text-[12.5px] text-muted-foreground">
        {result.flagged === 0
          ? "With no flats flagged, both columns score exactly the same flats. "
          : "The second column leaves out the flagged tuning flats. "}
        Zero flagged flats does not prove that no nights were blocked; the rule cannot detect every calendar
        issue.
      </p>
    </section>
  );
}

function LocationAccuracy({ report }: { report: ModelReport }) {
  const smallest = Math.min(...report.zones.map((zone) => zone.flats));
  return (
    <section
      aria-labelledby="accuracy-location"
      className="min-w-0 space-y-4 rounded-lg border bg-card p-4 sm:p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="accuracy-location" className="text-sm font-semibold">
          Accuracy by location
        </h2>
        <SourceLabel source="calculated" />
      </header>
      <p className="text-[12.5px] text-muted-foreground">
        Average nightly price error for the model in use, with 95% uncertainty intervals.
      </p>
      <div className="space-y-4">
        {ZONE_ORDER.map((name) => {
          const zone = report.zones.find((entry) => entry.distance_zone === name)!;
          const error = zone.errors.rate_share;
          return (
            <div key={name} className="space-y-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold">
                  {ZONE_NAMES[name]}{" "}
                  <span className="font-normal text-muted-foreground">· {count(zone.flats)} test flats</span>
                </span>
                <span className="font-semibold tabular-nums">{precisePercent(error.value)}</span>
              </div>
              <p className="text-[12.5px] text-muted-foreground tabular-nums">
                95% interval: {interval(error, precisePercent)} · {preciseEuro(zone.errors.rate_eur.value)} /
                night
              </p>
              {zone.flats === smallest && (
                <p className="flex items-start gap-2 text-[12.5px] text-muted-foreground">
                  <TriangleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                  Smallest zone sample. Fewer flats make this result less certain.
                </p>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-[12.5px] text-muted-foreground">
        Distance from Skanderbeg Square: centre under 1 km, middle 1–1.5 km, edge over 1.5 km. A zone is a
        distance band, not a named neighbourhood.
      </p>
    </section>
  );
}

export function AccuracyReport({
  report,
  failures,
}: {
  report: ModelReport;
  failures: FailureNote[] | null;
}) {
  const coverage = [
    { name: "Prices inside their ranges", entry: report.coverage.rate },
    { name: "Booked nights inside their ranges", entry: report.coverage.nights },
    { name: "Annual income inside its range", entry: report.coverage.income },
  ];
  const gain = [
    {
      name: "Price error reduction",
      entry: report.gain_over_baseline.rate_share,
      format: points,
      unit: "percentage points",
      detail: `Also ${preciseEuro(report.gain_over_baseline.rate_eur.value)} / night less error (95% interval: ${interval(report.gain_over_baseline.rate_eur, preciseEuro)}).`,
    },
    {
      name: "Booked nights error reduction",
      entry: report.gain_over_baseline.nights,
      format: points,
      unit: "percentage points",
    },
    {
      name: "Annual income error reduction",
      entry: report.gain_over_baseline.income_eur,
      format: preciseEuro,
      unit: "EUR per year",
    },
  ];
  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-muted-foreground">
        <p>
          Final test · <span className="tabular-nums">{count(report.test_flats)}</span> Tirana flats kept out
          of model fitting
        </p>
        <Badge variant="outline">Locked evaluation</Badge>
      </div>
      <AccuracyComparison report={report} />
      <section aria-labelledby="accuracy-gain" className="space-y-3">
        <header className="space-y-1">
          <h2 id="accuracy-gain" className="text-sm font-semibold">
            Improvement over the baseline
          </h2>
          <p className="text-[12.5px] text-muted-foreground">
            Positive values mean smaller errors. Percentage points (pp) measure the difference between two
            percentages. Income is annual revenue before tax and costs, not profit.
          </p>
        </header>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {gain.map((item) => (
            <NumberCard
              key={item.name}
              title={item.name}
              value={item.format(item.entry.value)}
              unit="less error"
              range={`95% interval: ${interval(item.entry, item.format)}`}
              source="calculated"
            >
              <p>{gainMeaning(item.entry)}</p>
              {item.detail && <p>{item.detail}</p>}
            </NumberCard>
          ))}
        </div>
      </section>
      <section aria-labelledby="accuracy-coverage" className="space-y-3">
        <header className="space-y-1">
          <h2 id="accuracy-coverage" className="text-sm font-semibold">
            How often do prediction ranges hold?
          </h2>
          <p className="text-[12.5px] text-muted-foreground">
            Coverage is the share of actual values inside their predicted ranges. The aim was 80%; this does
            not promise the same outcome for a new flat.
          </p>
        </header>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {coverage.map(({ name, entry }) => (
            <NumberCard
              key={name}
              title={name}
              value={precisePercent(entry.value)}
              unit="of test flats"
              range={`95% interval: ${interval(entry, precisePercent)}`}
              source="calculated"
            >
              <div
                role="meter"
                aria-label={name}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={entry.value * 100}
                aria-valuetext={precisePercent(entry.value)}
                className="relative h-2 rounded-full bg-muted"
              >
                <span
                  aria-hidden="true"
                  className="block h-full rounded-full bg-primary"
                  style={{ width: `${entry.value * 100}%` }}
                />
                <span
                  aria-hidden="true"
                  className="absolute -top-1 left-[80%] h-4 border-l-2 border-foreground"
                />
              </div>
              <p>Marker: the 80% aim.</p>
            </NumberCard>
          ))}
        </div>
      </section>
      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-2">
        <LocationAccuracy report={report} />
        <SuspiciousCalendars report={report} />
      </div>
      <AccuracyFailures report={report} failures={failures} />
      <section aria-labelledby="accuracy-limits" className="space-y-4 rounded-lg border bg-card p-4 sm:p-6">
        <h2 id="accuracy-limits" className="flex items-center gap-2 text-sm font-semibold">
          <Info aria-hidden="true" className="size-4" />
          What these results cannot tell us
        </h2>
        <ul className="grid list-disc gap-x-8 gap-y-2 pl-4 text-sm text-muted-foreground md:grid-cols-2">
          {report.limits.map((limit) => (
            <li key={limit}>{limit}</li>
          ))}
          <li>These figures describe past observations, not confirmed future bookings or income.</li>
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-[12.5px] text-muted-foreground">
          <p className="tabular-nums">
            Learned from {count(report.learned_from.tirana_flats)} Tirana flats and{" "}
            {count(report.learned_from.other_city_flats)} flats in {count(report.learned_from.other_cities)}{" "}
            other cities.
          </p>
          <p>
            Model {report.model_version} · Data through{" "}
            <time dateTime={report.data_date}>{report.data_date}</time>
          </p>
        </div>
      </section>
    </div>
  );
}
