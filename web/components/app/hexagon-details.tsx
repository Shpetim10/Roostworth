"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";

import { NumberCard } from "@/components/app/number-card";
import { MapRentalDetails } from "@/components/app/map-rental-details";
import { SourceLabel } from "@/components/app/source-label";
import { NotUpdatedBadge } from "@/components/app/update-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { count, euro, percent, range } from "@/lib/format";
import type { Grid, UsualSummer } from "@/lib/prediction";
import type { MapMoney } from "@/lib/map-rental";
import { describeSummer } from "@/lib/season";

export type MapCell = Grid["cells"][number];

function Details({
  cell,
  usualSummer,
  example,
  onTest,
  comparisonMoney,
}: {
  cell: MapCell;
  usualSummer: UsualSummer;
  example: boolean;
  onTest: () => void;
  comparisonMoney?: MapMoney;
}) {
  return (
    <div className="space-y-3">
      <NotUpdatedBadge />
      {example && (
        <>
          <Badge variant="outline">Example data</Badge>
          <p className="text-[12.5px] text-muted-foreground">
            These values and listing counts are made up, not real results for this area.
          </p>
        </>
      )}
      {cell.uncertain && (
        <p role="status" className="rounded-lg border bg-muted p-3 text-[12.5px]">
          Few real flats nearby, so the model is guessing more. The ranges express uncertainty.
        </p>
      )}
      <Button className="min-h-11 w-full" onClick={onTest}>
        Test my flat here
      </Button>
      {comparisonMoney && <MapRentalDetails cell={cell} money={comparisonMoney} />}
      <NumberCard
        title="Price per night"
        value={euro(cell.rate.likely)}
        unit="EUR per night"
        range={range(cell.rate.low, cell.rate.high, euro)}
        source="predicted"
      >
        Without cleaning fee.
      </NumberCard>
      <NumberCard
        title="Nights booked"
        value={percent(cell.nights.likely)}
        unit="of the year"
        range={range(cell.nights.low, cell.nights.high, percent)}
        source="predicted"
      />
      {!example && (
        <div className="space-y-2 rounded-lg border p-4 text-[12.5px]">
          <p>{describeSummer(usualSummer)}</p>
          <SourceLabel source="real" />
        </div>
      )}
      <NumberCard
        title="Nearby listings"
        value={count(cell.evidence)}
        unit="listings within 1 km"
        source="real"
      />
      <NumberCard
        title="Typical model error"
        value={percent(cell.typical_error, "en", 1)}
        unit="of the real price"
        source="calculated"
      >
        Average price error in the {cell.distance_zone} distance zone.
      </NumberCard>
    </div>
  );
}

export function HexagonDetails({
  cell,
  usualSummer,
  example,
  onClose,
  onTest,
  comparisonMoney,
}: {
  cell: MapCell;
  usualSummer: UsualSummer;
  example: boolean;
  onClose: () => void;
  onTest: () => void;
  comparisonMoney?: MapMoney;
}) {
  const mobile = useIsMobile();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!mobile) heading.current?.focus();
  }, [cell.cell, mobile]);
  const description = `${cell.distance_zone} distance zone · ${cell.cell}`;
  if (mobile)
    return (
      <Sheet
        open
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="max-h-[85dvh] rounded-t-lg bg-card text-card-foreground"
        >
          <SheetHeader className="border-b pr-16">
            <SheetTitle className="text-sm font-semibold">Selected area</SheetTitle>
            <SheetDescription className="text-[12.5px] break-all">{description}</SheetDescription>
            <SheetClose
              render={<Button variant="ghost" size="icon-lg" className="absolute top-2 right-2" />}
              aria-label="Close area details"
            >
              <X aria-hidden="true" />
            </SheetClose>
          </SheetHeader>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-6">
            <Details
              cell={cell}
              usualSummer={usualSummer}
              example={example}
              onTest={onTest}
              comparisonMoney={comparisonMoney}
            />
          </div>
        </SheetContent>
      </Sheet>
    );
  return (
    <aside
      aria-label="Selected area"
      className="max-h-[60vh] min-h-96 space-y-3 overflow-y-auto rounded-lg border bg-card p-4 text-card-foreground"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 ref={heading} tabIndex={-1} className="text-sm font-semibold outline-offset-4">
            Selected area
          </h2>
          <p className="mt-1 text-[12.5px] break-all text-muted-foreground">{description}</p>
        </div>
        <Button variant="ghost" size="icon-lg" aria-label="Close area details" onClick={onClose}>
          <X aria-hidden="true" />
        </Button>
      </div>
      <Details
        cell={cell}
        usualSummer={usualSummer}
        example={example}
        onTest={onTest}
        comparisonMoney={comparisonMoney}
      />
    </aside>
  );
}
