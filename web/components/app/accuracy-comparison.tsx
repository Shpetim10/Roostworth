"use client";

import { useId, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ErrorBar, Tooltip, XAxis, YAxis } from "recharts";

import { SourceLabel } from "@/components/app/source-label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChartContainer } from "@/components/ui/chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { percent } from "@/lib/format";
import {
  comparisonData,
  comparisonSummary,
  interval,
  preciseEuro,
  precisePercent,
  type ModelReport,
  type Version,
} from "@/lib/model-report";

const TICKS: Record<Version, string[]> = {
  baseline: ["Baseline"],
  tirana_only: ["Tirana", "only"],
  other_cities: ["Other", "cities", "untuned"],
  other_cities_tuned: ["Other", "cities", "tuned"],
};
function VersionTick({
  x = 0,
  y = 0,
  payload,
  shipped,
}: {
  x?: number;
  y?: number;
  payload?: { value: Version };
  shipped: Version;
}) {
  return (
    <text x={x} y={y} textAnchor="middle" fontSize={12} fill="var(--muted-foreground)">
      {(payload ? (payload.value === shipped ? ["Roostworth", "in use"] : TICKS[payload.value]) : []).map(
        (line, index) => (
          <tspan key={line} x={x} dy={index === 0 ? 16 : 15}>
            {line}
          </tspan>
        ),
      )}
    </text>
  );
}

export function AccuracyComparison({ report }: { report: ModelReport }) {
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  const data = comparisonData(report);
  const summary = data
    .map(
      (row) =>
        `${row.name}${row.inUse ? ", model in use" : ""}: ${precisePercent(row.value)}, interval ${precisePercent(row.low)} to ${precisePercent(row.high)}`,
    )
    .join("; ");
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="min-w-0 space-y-4 rounded-lg border bg-card p-4 sm:p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 id={`${id}-title`} className="text-sm font-semibold">
            Price errors on flats the models had not seen
          </h2>
          <p className="text-[12.5px] text-muted-foreground">
            Lower is better. Bars show average errors; whiskers show their 95% uncertainty intervals.
          </p>
        </div>
        <SourceLabel source="calculated" />
      </header>
      <p className="text-sm">{comparisonSummary(report)}</p>
      <p className="text-[12.5px] text-muted-foreground">
        Price error is the average percentage distance between predicted and actual nightly prices, counting
        both overestimates and underestimates.
      </p>
      <div id={`${id}-view`}>
        {asTable ? (
          <Table>
            <caption className="sr-only">
              Average nightly price errors on the same held-out flats, with 95% uncertainty intervals.
            </caption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Approach</TableHead>
                <TableHead scope="col" className="text-right">
                  Error (%)
                </TableHead>
                <TableHead scope="col" className="text-right">
                  95% interval (%)
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Error (EUR / night)
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((row) => {
                const euros = report.versions.find((version) => version.version === row.version)!.errors
                  .rate_eur;
                return (
                  <TableRow
                    key={row.version}
                    className={row.inUse ? "bg-primary/5 font-semibold" : undefined}
                  >
                    <TableCell className="min-w-40 whitespace-normal">
                      {row.name}
                      {row.inUse && (
                        <span className="ml-2">
                          <Badge variant="outline">Roostworth · In use</Badge>
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{precisePercent(row.value)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {precisePercent(row.low)} to {precisePercent(row.high)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {preciseEuro(euros.value)}
                      <span className="block text-[12.5px] font-normal text-muted-foreground">
                        {interval(euros, preciseEuro)}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <div role="img" aria-label={summary}>
            <ChartContainer
              aria-hidden="true"
              config={{ value: { label: "Average price error", color: "var(--primary)" } }}
              className="aspect-auto h-72 w-full tabular-nums sm:h-80"
            >
              <BarChart
                data={data}
                accessibilityLayer={false}
                margin={{ top: 20, right: 12, bottom: 20, left: 0 }}
              >
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="version"
                  tick={<VersionTick shipped={report.shipped} />}
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                  height={45}
                />
                <YAxis
                  tickFormatter={(value: number) => percent(value)}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                  width={48}
                  domain={[0, Math.max(...data.map((row) => row.high)) * 1.1 || 1]}
                />
                <Tooltip
                  cursor={{ fill: "var(--muted)" }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.[0]) return null;
                    const row = payload[0].payload as ReturnType<typeof comparisonData>[number];
                    return (
                      <div className="max-w-64 space-y-1 rounded-lg border bg-popover p-3 text-[12.5px] text-popover-foreground shadow-sm">
                        <p className="font-semibold">
                          {row.name}
                          {row.inUse && " · In use"}
                        </p>
                        <p className="tabular-nums">{precisePercent(row.value)} average error</p>
                        <p className="tabular-nums">
                          95% interval: {precisePercent(row.low)} to {precisePercent(row.high)}
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="value" maxBarSize={100} isAnimationActive={false}>
                  {data.map((row) => (
                    <Cell key={row.version} fill={row.inUse ? "var(--primary)" : "var(--muted-foreground)"} />
                  ))}
                  <ErrorBar
                    dataKey="error"
                    isAnimationActive={false}
                    direction="y"
                    width={8}
                    strokeWidth={1.5}
                    stroke="var(--foreground)"
                  />
                </Bar>
              </BarChart>
            </ChartContainer>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="outline"
          className="min-h-11"
          aria-expanded={asTable}
          aria-controls={`${id}-view`}
          onClick={() => setAsTable(!asTable)}
        >
          {asTable ? "Show as chart" : "Show as table"}
        </Button>
        <p className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
          <span aria-hidden="true" className="size-2.5 rounded-sm bg-primary" />
          Burgundy marks the model in use, chosen before the test.
        </p>
      </div>
      <p className="text-[12.5px] text-muted-foreground">
        Baseline: a simple rule based on the middle price of comparable flats. Tirana tuning: adapting
        learning from other cities to local flats. A 95% interval shows how uncertain the measured error is
        when whole areas are drawn again from the same test sample.
      </p>
    </section>
  );
}
