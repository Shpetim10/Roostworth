"use client";

import { useState } from "react";

import type { MapCell } from "@/components/app/hexagon-details";
import { SourceLabel } from "@/components/app/source-label";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { count, euro, percent, range } from "@/lib/format";
import { mapRental, rentalWinner, signedEuro, type MapMoney } from "@/lib/map-rental";

const columns = [
  { key: "cell", label: "Area" },
  { key: "rate", label: "Price per night" },
  { key: "nights", label: "Nights booked" },
  { key: "evidence", label: "Nearby listings" },
  { key: "typical_error", label: "Typical model error" },
] as const;
type SortKey = (typeof columns)[number]["key"] | "difference";
const value = (cell: MapCell, key: SortKey, money?: MapMoney) =>
  key === "difference"
    ? (mapRental(cell, money).difference?.likely ?? null)
    : key === "rate" || key === "nights"
      ? cell[key].likely
      : cell[key];

export function HexagonList({
  cells,
  selected,
  onSelect,
  comparisonMoney,
}: {
  cells: MapCell[];
  selected: string | null;
  onSelect: (cell: string) => void;
  comparisonMoney?: MapMoney;
}) {
  const [chosenSort, setSort] = useState<{ key: SortKey; ascending: boolean }>({
    key: "cell",
    ascending: true,
  });
  const sort =
    chosenSort.key === "difference" && !comparisonMoney
      ? { key: "cell" as const, ascending: true }
      : chosenSort;
  const shownColumns = comparisonMoney
    ? [...columns, { key: "difference" as const, label: "Annual net difference" }]
    : columns;
  const rows = cells.toSorted((a, b) => {
    const first = value(a, sort.key, comparisonMoney),
      second = value(b, sort.key, comparisonMoney);
    if (first === null || second === null)
      return first === second ? a.cell.localeCompare(b.cell) : first === null ? 1 : -1;
    const difference =
      typeof first === "number" && typeof second === "number"
        ? first - second
        : String(first).localeCompare(String(second));
    return (sort.ascending ? difference : -difference) || a.cell.localeCompare(b.cell);
  });
  return (
    <Table className="table-fixed max-md:block md:min-w-[46rem]">
      <TableCaption className="px-2 text-left max-md:block">
        Select an area to view its details and test your flat. Sort predictions by their likely value.
      </TableCaption>
      <TableHeader className="max-md:block">
        <TableRow className="max-md:flex max-md:flex-wrap">
          {shownColumns.map(({ key, label }) => (
            <TableHead
              key={key}
              scope="col"
              aria-sort={sort.key === key ? (sort.ascending ? "ascending" : "descending") : "none"}
              className="whitespace-normal max-md:block"
            >
              <Button
                variant="ghost"
                className="h-auto min-h-11 w-full justify-start px-0 text-left whitespace-normal"
                onClick={() => setSort({ key, ascending: sort.key !== key || !sort.ascending })}
              >
                {label}
                <span aria-hidden="true">{sort.key === key ? (sort.ascending ? " ↑" : " ↓") : " ↕"}</span>
              </Button>
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody className="max-md:block">
        {rows.map((cell) => {
          const rental = comparisonMoney ? mapRental(cell, comparisonMoney) : null;
          return (
            <TableRow
              key={cell.cell}
              data-state={selected === cell.cell ? "selected" : undefined}
              className="max-md:block max-md:py-3"
            >
              <TableCell className="align-top whitespace-normal max-md:block">
                <Button
                  variant="outline"
                  className="h-auto min-h-11 w-full flex-col items-start px-2 py-2 text-left whitespace-normal"
                  aria-label={`Select area ${cell.cell}`}
                  aria-pressed={selected === cell.cell}
                  onClick={() => onSelect(cell.cell)}
                >
                  <span className="capitalize">{cell.distance_zone} zone</span>
                  <span className="text-[12.5px] break-all tabular-nums">{cell.cell}</span>
                </Button>
                {cell.uncertain && (
                  <p className="mt-2 text-[12.5px] text-muted-foreground">
                    Few real flats nearby; more uncertainty.
                  </p>
                )}
              </TableCell>
              <TableCell className="align-top whitespace-normal tabular-nums max-md:block">
                <p className="md:sr-only">Price per night</p>
                <p>{euro(cell.rate.likely)} / night</p>
                <p className="text-[12.5px] text-muted-foreground">
                  {range(cell.rate.low, cell.rate.high, euro)}
                </p>
                <SourceLabel source="predicted" />
              </TableCell>
              <TableCell className="align-top whitespace-normal tabular-nums max-md:block">
                <p className="md:sr-only">Nights booked</p>
                <p>{percent(cell.nights.likely)} of the year</p>
                <p className="text-[12.5px] text-muted-foreground">
                  {range(cell.nights.low, cell.nights.high, percent)}
                </p>
                <SourceLabel source="predicted" />
              </TableCell>
              <TableCell className="align-top whitespace-normal tabular-nums max-md:block">
                <p>{count(cell.evidence)} listings within 1 km</p>
                <SourceLabel source="real" />
              </TableCell>
              <TableCell className="align-top whitespace-normal tabular-nums max-md:block">
                <p>{percent(cell.typical_error, "en", 1)} of the real price</p>
                <p className="text-[12.5px] text-muted-foreground">
                  Average price error · {cell.distance_zone} zone
                </p>
                <SourceLabel source="calculated" />
              </TableCell>
              {comparisonMoney && (
                <TableCell className="align-top whitespace-normal tabular-nums max-md:block">
                  <p className="md:sr-only">Annual net difference</p>
                  <p>
                    {rental?.difference
                      ? `${signedEuro(rental.difference.likely)} / year`
                      : "Comparison unavailable"}
                  </p>
                  <p className="text-[12.5px] text-muted-foreground">
                    {rentalWinner(rental?.difference?.likely ?? null)}
                  </p>
                  <SourceLabel source="calculated" />
                </TableCell>
              )}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
