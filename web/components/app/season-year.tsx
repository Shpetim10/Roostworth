"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Area, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";

import { LoadingText, Placeholder } from "@/components/app/loading";
import { SourceLabel } from "@/components/app/source-label";
import { NotUpdatedBadge, UpdatePanel } from "@/components/app/update-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { range } from "@/lib/format";
import type { UpdateState } from "@/lib/newest";
import type { Season } from "@/lib/prediction";
import {
  compareSeasons,
  describeSummer,
  MONTH_NAMES,
  SEASON_VIEWS,
  seasonSummary,
  type SeasonView,
} from "@/lib/season";

const CHART_COLOURS = { likely: { label: "Most likely", color: "var(--chart-1)" } };

function YearChart({ months, view }: { months: Season["months"]; view: SeasonView }) {
  const { unit, format } = SEASON_VIEWS[view];
  const points = months.map((entry) => ({
    name: MONTH_NAMES[entry.month - 1],
    likely: entry[view].likely,
    ends: [entry[view].low, entry[view].high],
  }));
  return (
    <ChartContainer aria-hidden="true" config={CHART_COLOURS} className="aspect-auto h-64 w-full">
      <ComposedChart
        data={points}
        accessibilityLayer={false}
        margin={{ top: 8, right: 16, bottom: 0, left: 0 }}
      >
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="name"
          tickFormatter={(name: string) => name.slice(0, 3)}
          interval="equidistantPreserveStart"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
        />
        <YAxis
          domain={[0, "auto"]}
          tickFormatter={(value: number) => format(value)}
          tickLine={false}
          axisLine={false}
          width={52}
        />
        <ChartTooltip
          content={({ active, payload }) => {
            const point: (typeof points)[number] | undefined = payload?.[0]?.payload;
            if (!active || !point) return null;
            return (
              <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground tabular-nums shadow-md">
                <p className="font-semibold">{point.name}</p>
                <p>
                  {format(point.likely)} {unit}
                </p>
                <p className="text-muted-foreground">{range(point.ends[0], point.ends[1], format)}</p>
              </div>
            );
          }}
        />
        <Area
          dataKey="ends"
          type="linear"
          stroke="none"
          fill="var(--color-likely)"
          fillOpacity={0.18}
          activeDot={false}
          isAnimationActive={false}
        />
        <Line
          dataKey="likely"
          type="linear"
          stroke="var(--color-likely)"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4 }}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ChartContainer>
  );
}

function YearTable({ months, view }: { months: Season["months"]; view: SeasonView }) {
  const { label, unit, format } = SEASON_VIEWS[view];
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Month</TableHead>
          <TableHead scope="col" className="h-auto py-2 text-right whitespace-normal">
            {label} <span className="block text-xs font-normal text-muted-foreground">{unit}</span>
          </TableHead>
          <TableHead scope="col" className="text-right">
            Range
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {months.map((entry) => (
          <TableRow key={entry.month}>
            <TableCell>{MONTH_NAMES[entry.month - 1]}</TableCell>
            <TableCell className="text-right tabular-nums">{format(entry[view].likely)}</TableCell>
            <TableCell className="text-right text-muted-foreground tabular-nums">
              {range(entry[view].low, entry[view].high, format)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** Income, nights and price of the flat from January to December. */
export function SeasonYear({
  answer: data,
  state,
  onRetry,
  stressed,
  fitsTheYear,
}: {
  answer: Season | undefined;
  state: UpdateState;
  onRetry: () => void;
  stressed: boolean;
  /** False if the months still belong to an earlier flat than the yearly figures. */
  fitsTheYear: boolean;
}) {
  const [view, setView] = useState<SeasonView>("income");
  const [asTable, setAsTable] = useState(false);
  const { unit } = SEASON_VIEWS[view];
  const loading = state === "loading" || state === "updating";

  const section = (
    <section aria-labelledby="season-year" aria-busy={loading} className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="season-year" className="font-display text-2xl">
          Income over the year
        </h2>
        {data && <SourceLabel source="predicted" />}
        {data?.example && <Badge variant="outline">Example data</Badge>}
        {data && <NotUpdatedBadge />}
        {loading && (
          <span aria-live="polite" className="text-sm">
            <LoadingText>{data ? "Updating the months…" : "Loading the months…"}</LoadingText>
          </span>
        )}
      </div>
      {state === "loading" && (
        <>
          <Placeholder className="h-5 w-full max-w-md" />
          <Placeholder className="h-11 w-72 max-w-full" />
          <Placeholder className="h-64 rounded-lg" />
          <Placeholder className="h-11 w-32" />
        </>
      )}
      {!data && state === "failed" && (
        <div className="rounded-lg border bg-card p-6 text-sm">
          <div role="alert">
            <TriangleAlert aria-hidden="true" className="mb-3 size-5 text-muted-foreground" />
            <h3 className="font-semibold">Months unavailable</h3>
            <p className="mt-2 text-muted-foreground">
              Check that the local prediction service is running. The yearly figures above are not affected.
            </p>
          </div>
          <Button variant="outline" className="mt-4 min-h-11" onClick={onRetry}>
            <RotateCcw aria-hidden="true" />
            Load the months again
          </Button>
        </div>
      )}
      {data && (
        <>
          <p className="text-sm">{compareSeasons(data)}</p>
          <ToggleGroup
            aria-label="What to show per month"
            variant="outline"
            size="lg"
            value={[view]}
            onValueChange={([name]) => {
              // Pressing the active button again keeps it.
              if (name) setView(name as SeasonView);
            }}
          >
            {Object.entries(SEASON_VIEWS).map(([name, { label }]) => (
              <ToggleGroupItem key={name} value={name} className="min-h-11 aria-pressed:border-primary">
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {asTable ? (
            <YearTable months={data.months} view={view} />
          ) : (
            <div className="space-y-2">
              <p className="text-[12.5px] text-muted-foreground">
                In {unit}. The line is the most likely value, the shaded area the range.
              </p>
              <div role="img" aria-label={seasonSummary(data, view)}>
                <YearChart months={data.months} view={view} />
              </div>
            </div>
          )}
          <Button variant="outline" className="min-h-11" onClick={() => setAsTable((shown) => !shown)}>
            {asTable ? "Show as chart" : "Show as table"}
          </Button>
          {!data.example && (
            <p className="flex flex-wrap items-center gap-2 text-sm">
              {describeSummer(data.usual_summer)}
              <SourceLabel source="real" />
            </p>
          )}
          <div className="space-y-2 text-[12.5px] text-muted-foreground">
            <p>
              {fitsTheYear &&
                "The most likely incomes of the twelve months add up to the predicted yearly income. "}
              Before tax and costs.
              {stressed && " The stress test does not change this part."}
            </p>
            {data.months.some(({ nights }) => nights.low === 0) && (
              <p>
                A range that starts at 0 means that the month can stay empty. Many flats in our data had
                months without a booking.
              </p>
            )}
            {!data.example && (
              <p>
                The seasons are the average of Tirana flats over one year. The model does not know a season of
                your flat alone, so trust summer and winter more than a single month.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
  return data ? (
    <UpdatePanel state={state} name="months" onRetry={onRetry}>
      {section}
    </UpdatePanel>
  ) : (
    section
  );
}
