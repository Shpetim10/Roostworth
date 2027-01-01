import { Check, TriangleAlert, X } from "lucide-react";
import type { ReactNode } from "react";

import { type Source, SourceLabel } from "@/components/app/source-label";
import { VersionChart } from "@/components/app/version-chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { describeSize } from "@/lib/flat";
import { count, euro, percent, range } from "@/lib/format";
import {
  CENTS,
  chartTitle,
  describeLeads,
  describeWorstZone,
  type Estimate,
  type Marks,
  MEASURES,
  PASS_MARKS,
  POINTS,
  type Report,
  SHARE,
  VERSIONS,
  verdict,
  write,
  writeRange,
  ZONES,
} from "@/lib/report";
import type { Results } from "@/lib/report-files";

const NOTE = "text-[12.5px] text-muted-foreground";

function Section({
  id,
  title,
  source,
  children,
}: {
  id: string;
  title: string;
  source?: Source;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={id} className="font-display text-2xl text-balance">
          {title}
        </h2>
        {source && <SourceLabel source={source} />}
      </div>
      {children}
    </section>
  );
}

function Columns({ first, others }: { first: string; others: { name: string; unit?: string }[] }) {
  return (
    <TableHeader>
      <TableRow>
        <TableHead scope="col">{first}</TableHead>
        {others.map(({ name, unit }, index) => (
          <TableHead
            key={index}
            scope="col"
            className="h-auto px-1 py-2 text-right whitespace-normal sm:px-2"
          >
            {name}
            {unit && <span className="block text-xs font-normal text-muted-foreground">{unit}</span>}
          </TableHead>
        ))}
      </TableRow>
    </TableHeader>
  );
}

function Name({ children, about }: { children: ReactNode; about?: string }) {
  return (
    <TableHead scope="row" className="h-auto py-2 font-normal whitespace-normal">
      {children}
      {about && <span className="block text-xs text-muted-foreground">{about}</span>}
    </TableHead>
  );
}

/** A result with its interval below it. On phones the interval takes two lines, so that no column is cut off. */
function Result({
  result,
  measure,
  children,
}: {
  result: Estimate;
  measure: Parameters<typeof write>[1];
  children?: ReactNode;
}) {
  return (
    <TableCell className="px-1 text-right whitespace-normal tabular-nums sm:px-2 sm:whitespace-nowrap">
      {write(result.value, measure)}
      <span className="block text-xs text-muted-foreground">{writeRange(result, measure)}</span>
      {children && <span className="block text-xs font-medium">{children}</span>}
    </TableCell>
  );
}

function Gain({ report, marks }: { report: Report; marks: Marks | null }) {
  const errorsOf = (version: Report["shipped"]) =>
    report.versions.find((result) => result.version === version)?.errors;
  const [baseline, shipped] = [errorsOf("baseline"), errorsOf(report.shipped)];
  if (!baseline || !shipped) return null;
  return (
    <Section id="gain" title="How much better than the simple rule?" source="calculated">
      <p className="text-sm">
        The lead is the average error of the simple rule minus that of the app. It can be luck if its
        interval, the smaller figures, includes zero.
      </p>
      <Table>
        <Columns
          first="Average error"
          others={[{ name: VERSIONS.baseline.name }, { name: "The app" }, { name: "Lead" }]}
        />
        <TableBody>
          {MEASURES.map(({ key, name, unit, error, gain }) => (
            <TableRow key={key}>
              <Name about={unit}>{name}</Name>
              <Result result={baseline[key]} measure={error} />
              <Result result={shipped[key]} measure={error} />
              <Result result={report.gain_over_baseline[key]} measure={gain}>
                {verdict(report.gain_over_baseline[key])}
              </Result>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className={NOTE}>
        A point is one percentage point. For nights, 1 point is 1% of the year, so about 4 nights.
      </p>
      {marks && (
        <>
          <h3 className="font-semibold">Did it pass the marks we set beforehand?</h3>
          <Table>
            <Columns first="Mark" others={[{ name: "Price" }, { name: "Nights" }]} />
            <TableBody>
              {Object.entries(PASS_MARKS).map(([key, text]) => (
                <TableRow key={key}>
                  <Name>{text}</Name>
                  {[marks.rate, marks.nights].map((target, index) => {
                    const met = target[key as keyof typeof PASS_MARKS];
                    const Icon = met ? Check : X;
                    return (
                      <TableCell key={index} className="text-right">
                        <span className="inline-flex items-center gap-1">
                          <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
                          {met ? "Met" : "Missed"}
                        </span>
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className={NOTE}>
            We wrote these marks down before any model was scored. For price they count the error in percent,
            not in euros. That error is kind to guesses that are too low. If the app and the simple rule both
            get one number that makes up for this, the lead is {write(marks.fairer_gain.value, POINTS)} (
            {writeRange(marks.fairer_gain, POINTS)}).
          </p>
        </>
      )}
    </Section>
  );
}

const AIM = 0.8; // the ranges are built for it, see ml/ranges.py

function Ranges({ coverage }: { coverage: Report["coverage"] }) {
  return (
    <Section id="ranges" title="How often is the real value inside the range?" source="calculated">
      <p className="text-sm">
        The app shows a range with every prediction. It is made to hold the real value for {percent(AIM)} of
        flats, so about one flat in five falls outside it.
      </p>
      <Table>
        <Columns first="Range for" others={[{ name: "Real values inside", unit: "of the test flats" }]} />
        <TableBody>
          {(
            [
              ["Price", coverage.rate],
              ["Nights booked", coverage.nights],
              ["Income", coverage.income],
            ] as const
          ).map(([name, result]) => (
            <TableRow key={name}>
              <Name>{name}</Name>
              <Result result={result} measure={SHARE} />
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}

function Zones({ report }: { report: Report }) {
  return (
    <Section id="zones" title="Where is it less accurate?" source="calculated">
      <p className="text-sm">{describeWorstZone(report)}</p>
      <Table>
        <Columns
          first="Zone"
          others={[
            { name: "Price error", unit: "of the real price" },
            { name: "Price error", unit: "EUR per night" },
            { name: "Nights error", unit: "of the year" },
          ]}
        />
        <TableBody>
          {report.zones.map(({ distance_zone: zone, flats, errors }) => (
            <TableRow key={zone}>
              <Name about={`${ZONES[zone]}, ${count(flats)} flats`}>
                <span className="capitalize">{zone}</span>
              </Name>
              <Result result={errors.rate_share} measure={SHARE} />
              <Result result={errors.rate_eur} measure={CENTS} />
              <Result result={errors.nights} measure={POINTS} />
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}

function WorstFlats({ flats, reasons }: { flats: Report["worst_flats"]; reasons: string[] }) {
  return (
    <Section id="worst" title="Our ten worst predictions">
      <p className="text-sm">
        The test flats whose predicted price was furthest off, in percent of the real price. “We learned from”
        means the Tirana flats that are not in the test.
      </p>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span className="flex items-center gap-2">
          Real price <SourceLabel source="real" />
        </span>
        <span className="flex items-center gap-2">
          Predicted price with its range <SourceLabel source="predicted" />
        </span>
      </p>
      {reasons.length === 0 && (
        <p className="text-sm text-muted-foreground">The reasons in docs/failures.md could not be read.</p>
      )}
      <ol className="grid gap-4 lg:grid-cols-2">
        {flats.map(({ distance_zone: zone, real_rate: real, predicted_rate: predicted, ...size }, index) => (
          <li key={index} className="space-y-2 rounded-lg border bg-card p-4 text-sm">
            <h3 className="font-semibold">
              {index + 1}. {describeSize(size)}, {zone}
            </h3>
            <dl className="flex flex-wrap gap-x-6 gap-y-1 tabular-nums">
              <div className="flex gap-2">
                <dt className="text-muted-foreground">Real</dt>
                <dd>{euro(real)} per night</dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-muted-foreground">Predicted</dt>
                <dd>
                  {euro(predicted.likely)} ({range(predicted.low, predicted.high, euro)})
                </dd>
              </div>
            </dl>
            {reasons[index] && <p className="text-muted-foreground">{reasons[index]}</p>}
          </li>
        ))}
      </ol>
    </Section>
  );
}

function SuspiciousCalendars({ result }: { result: Report["suspicious_calendars"] }) {
  const { flats, flagged, all_flats: all, without_flagged: without } = result;
  return (
    <Section id="calendars" title="Are blocked nights counted as booked?" source="calculated">
      <p className="text-sm">
        An owner can block a calendar without a guest, and that could look like a full flat. We searched the{" "}
        {count(flats)} Tirana flats we learned from for such calendars: {count(flagged)} of {count(flats)}{" "}
        look suspicious{flagged === 0 && ", so the errors with and without them are the same"}.
      </p>
      <Table>
        <Columns
          first="Average error"
          others={[
            { name: "Price", unit: "of the real price" },
            { name: "Price", unit: "EUR per night" },
            { name: "Nights", unit: "of the year" },
          ]}
        />
        <TableBody>
          {[
            { name: `All ${count(flats)} flats`, errors: all },
            { name: "Without suspicious ones", errors: without },
          ].map(({ name, errors }) => (
            <TableRow key={name}>
              <Name>{name}</Name>
              <TableCell className="text-right tabular-nums">{write(errors.rate_share, SHARE)}</TableCell>
              <TableCell className="text-right tabular-nums">{write(errors.rate_eur, CENTS)}</TableCell>
              <TableCell className="text-right tabular-nums">{write(errors.nights, POINTS)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className={NOTE}>
        These errors are not from the final test. Each of these flats was predicted by a model that had not
        seen it, but we chose the model with their help, so the final test counts more.
      </p>
    </Section>
  );
}

/** The result of the final test in plain words, the chart first. */
export function Accuracy({ results }: { results: Results | null }) {
  if (!results)
    return (
      <div role="alert" className="rounded-lg border bg-card p-6 text-sm">
        <TriangleAlert aria-hidden="true" className="mb-3 size-5 text-muted-foreground" />
        <h2 className="font-semibold">Test results unavailable</h2>
        <p className="mt-2 text-muted-foreground">
          The file models/model_report.json is missing or cannot be read. Take it from Git again, then build
          and start the app again. The other pages are not affected.
        </p>
      </div>
    );
  const { report, marks, reasons } = results;
  const { learned_from: learned } = report;
  return (
    <div className="grid max-w-5xl grid-cols-1 gap-12">
      <Section id="versions" title={chartTitle(report)} source="calculated">
        <p className="text-sm">
          We let four versions guess the price of {count(report.test_flats)} real Tirana flats that none of
          them had seen. The bars show how far off they were on average, in percent of the real price. Shorter
          is better.
        </p>
        <p className="text-sm">{describeLeads(report)}</p>
        <VersionChart report={report} />
        <p className={NOTE}>
          The price error is the average distance between the predicted and the real price per night, too high
          or too low. The thin line is the 95% interval: with other test flats, the error would probably lie
          there. The app learned from {count(learned.tirana_flats)} other Tirana flats and{" "}
          {count(learned.other_city_flats)} flats in {count(learned.other_cities)} other cities.
        </p>
      </Section>
      <Gain report={report} marks={marks} />
      <Ranges coverage={report.coverage} />
      <Zones report={report} />
      <WorstFlats flats={report.worst_flats} reasons={reasons} />
      <SuspiciousCalendars result={report.suspicious_calendars} />
      <Section id="limits" title="What these numbers cannot tell you">
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {report.limits.map((limit) => (
            <li key={limit}>{limit}</li>
          ))}
        </ul>
        <p className={NOTE}>
          Model version: {report.model_version}. Data through{" "}
          <time dateTime={report.data_date}>{report.data_date}</time>.
        </p>
      </Section>
    </div>
  );
}
