"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { percent } from "@/lib/format";
import { CENTS, chartSummary, type Report, SHARE, VERSIONS, write, writeRange } from "@/lib/report";
import { cn } from "@/lib/utils";

const COLUMNS = "lg:grid-cols-[15rem_minmax(0,1fr)_8.5rem]";

function Bars({ report: { versions, shipped } }: { report: Report }) {
  const end = Math.max(...versions.map(({ errors }) => errors.rate_share.high));
  const step = end > 1 ? 0.5 : 0.1;
  const ticks = Array.from({ length: Math.floor(end / step) + 1 }, (_, index) => index * step);
  const place = (share: number) => `${(share / end) * 100}%`;
  return (
    <div className="space-y-4 lg:space-y-3">
      {versions.map(({ version, errors: { rate_share: error } }) => {
        const used = version === shipped;
        return (
          <div
            key={version}
            data-version={version}
            className={cn(
              "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 text-sm",
              COLUMNS,
            )}
          >
            <div>
              <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", used && "font-semibold")}>
                {VERSIONS[version].name}
                {used && <Badge variant="secondary">Used in the app</Badge>}
              </p>
              <p className="text-[12.5px] text-muted-foreground">{VERSIONS[version].about}</p>
            </div>
            <div className="self-start text-right tabular-nums lg:order-last lg:self-center">
              <p className={cn("text-base", used && "font-semibold")}>{write(error.value, SHARE)}</p>
              <p className="text-[12.5px] text-muted-foreground">{writeRange(error, SHARE)}</p>
            </div>
            <div className="relative col-span-2 h-5 border-l border-foreground/40 lg:col-span-1">
              <div
                data-bar=""
                className={cn("h-full rounded-r", used ? "bg-chart-1" : "bg-chart-3")}
                style={{ width: place(error.value) }}
              />
              {/* The interval. Its edge in the page colour keeps it visible on top of the bar. */}
              <div
                data-interval=""
                className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-foreground ring-1 ring-background before:absolute before:-top-1 before:left-0 before:h-2.5 before:w-0.5 before:bg-foreground after:absolute after:-top-1 after:right-0 after:h-2.5 after:w-0.5 after:bg-foreground"
                style={{ left: place(error.low), right: `calc(100% - ${place(error.high)})` }}
              />
            </div>
          </div>
        );
      })}
      <div className={cn("grid gap-x-4", COLUMNS)}>
        <div className="relative h-5 border-t text-[12.5px] text-muted-foreground tabular-nums lg:col-start-2">
          {ticks.map((tick) => (
            <span
              key={tick}
              className={cn("absolute top-1", tick > 0 && "-translate-x-1/2")}
              style={{ left: place(tick) }}
            >
              {percent(tick)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function VersionTable({ report: { versions, shipped } }: { report: Report }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Version</TableHead>
          {["of the real price", "EUR per night"].map((unit) => (
            <TableHead key={unit} scope="col" className="h-auto py-2 text-right whitespace-normal">
              Price error <span className="block text-xs font-normal text-muted-foreground">{unit}</span>
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {versions.map(({ version, errors }) => (
          <TableRow key={version} className={cn(version === shipped && "font-semibold")}>
            <TableCell className="whitespace-normal">
              {VERSIONS[version].name}
              {version === shipped && " (used in the app)"}
            </TableCell>
            {[
              { result: errors.rate_share, measure: SHARE },
              { result: errors.rate_eur, measure: CENTS },
            ].map(({ result, measure }, index) => (
              <TableCell key={index} className="text-right tabular-nums">
                {write(result.value, measure)}
                <span className="block text-xs font-normal text-muted-foreground">
                  {writeRange(result, measure)}
                </span>
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** The price error of the four versions side by side, as bars or as a table. */
export function VersionChart({ report }: { report: Report }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <div className="space-y-4">
      {asTable ? (
        <VersionTable report={report} />
      ) : (
        <div role="img" aria-label={chartSummary(report)}>
          <Bars report={report} />
        </div>
      )}
      <Button variant="outline" className="min-h-11" onClick={() => setAsTable((shown) => !shown)}>
        {asTable ? "Show as chart" : "Show as table"}
      </Button>
    </div>
  );
}
