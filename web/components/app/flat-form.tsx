"use client";

import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { useId, useState } from "react";

import { Amenities, MAIN_AMENITIES } from "@/components/app/flat-amenities";
import { FlatNumberField } from "@/components/app/flat-number-field";
import { useFlat, useMoney } from "@/components/app/flat-provider";
import { Placeholder } from "@/components/app/loading";
import { SourceLabel } from "@/components/app/source-label";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";
import { useIsMobile } from "@/hooks/use-mobile";
import { AMENITIES, flatSchema, moneySchema } from "@/lib/flat";
import { cn } from "@/lib/utils";

function FormFields({ wide = false }: { wide?: boolean }) {
  const { flat, setFlat } = useFlat();
  const { money, setMoney } = useMoney();
  const bedroomsId = useId();
  const guestsId = useId();
  const { shape } = flatSchema;

  return (
    <form
      noValidate
      onSubmit={(event) => event.preventDefault()}
      className={
        wide
          ? "grid items-start gap-8 text-sm lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"
          : "space-y-6 text-sm"
      }
    >
      <section aria-label="Your flat" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Your flat</h2>
          <SourceLabel source="entered" />
        </div>
        <div className="grid grid-cols-2 items-start gap-4">
          <Field>
            <FieldLabel htmlFor={bedroomsId} className="text-sm font-normal">
              Bedrooms
            </FieldLabel>
            <Select
              value={flat.bedrooms}
              onValueChange={(bedrooms) => {
                if (bedrooms !== null) setFlat({ bedrooms });
              }}
            >
              <SelectTrigger id={bedroomsId} className="w-full tabular-nums data-[size=default]:h-10">
                <SelectValue>{flat.bedrooms === 0 ? "Studio" : String(flat.bedrooms)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: (shape.bedrooms.maxValue ?? 6) + 1 }, (_, value) => (
                  <SelectItem key={value} value={value}>
                    {value === 0 ? "Studio" : String(value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <FlatNumberField
            label="Guests"
            value={flat.guests}
            schema={shape.guests}
            integer
            onValueChange={(guests) => setFlat({ guests })}
            message="Enter a whole number of guests from 1 to 16."
          />
          <FlatNumberField
            label="Beds"
            value={flat.beds}
            schema={shape.beds}
            integer
            onValueChange={(beds) => setFlat({ beds })}
            message="Enter a whole number of beds from 1 to 16."
          />
          <FlatNumberField
            label="Bathrooms"
            value={flat.baths}
            schema={shape.baths}
            onValueChange={(baths) => setFlat({ baths })}
            message="Enter bathrooms from 0.5 to 6, in steps of 0.5."
          />
        </div>
        <Field>
          <span id={guestsId} className="text-[12.5px] text-muted-foreground">
            Adjust guest capacity
          </span>
          <Slider
            aria-labelledby={guestsId}
            className="py-3"
            value={[flat.guests]}
            min={shape.guests.minValue ?? 1}
            max={shape.guests.maxValue ?? 16}
            step={1}
            onValueChange={(value) => setFlat({ guests: Array.isArray(value) ? value[0] : value })}
          />
        </Field>
        <Amenities
          title="Main amenities"
          items={MAIN_AMENITIES}
          selected={flat.amenities}
          onChange={(amenities) => setFlat({ amenities })}
        />
        <Collapsible>
          <CollapsibleTrigger
            render={<Button type="button" variant="ghost" className="group w-full justify-between px-0" />}
          >
            More details <ChevronDown aria-hidden="true" className="group-data-panel-open:rotate-180" />
          </CollapsibleTrigger>
          {/* Both change the price, so they can be seen while the section is closed. */}
          <p className="text-[12.5px] text-muted-foreground tabular-nums">
            Minimum stay:{" "}
            {flat.min_nights === null
              ? "not given"
              : `${flat.min_nights} ${flat.min_nights === 1 ? "night" : "nights"}`}
            . Cleaning fee: {flat.cleaning_fee === null ? "not given" : `€${flat.cleaning_fee} per stay`}.
          </p>
          <CollapsibleContent keepMounted>
            <div className="space-y-5 pt-4">
              <div className="grid grid-cols-2 items-start gap-4">
                <FlatNumberField
                  label="Minimum stay (nights)"
                  value={flat.min_nights}
                  schema={shape.min_nights}
                  nullable
                  integer
                  helper="We start with a typical Tirana value."
                  onValueChange={(min_nights) => setFlat({ min_nights })}
                  message="Enter 1 to 30 whole nights, or leave this blank."
                />
                <FlatNumberField
                  label="Cleaning fee (€ / stay)"
                  value={flat.cleaning_fee}
                  schema={shape.cleaning_fee}
                  nullable
                  helper="We start with a typical Tirana value."
                  onValueChange={(cleaning_fee) => setFlat({ cleaning_fee })}
                  message="Enter a cleaning fee from €0 to €200, or leave this blank."
                />
              </div>
              <Amenities
                title="Other amenities"
                items={AMENITIES.filter((item) => !MAIN_AMENITIES.includes(item))}
                selected={flat.amenities}
                onChange={(amenities) => setFlat({ amenities })}
              />
            </div>
          </CollapsibleContent>
        </Collapsible>
      </section>
      <section
        aria-label="Your money"
        className={
          wide
            ? "space-y-5 border-t pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8"
            : "space-y-5 border-t pt-6"
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Your money</h2>
          <SourceLabel source="entered" />
        </div>
        <p className="text-[12.5px] text-muted-foreground">
          Saved in this browser. These amounts stay private.
        </p>
        <FlatNumberField
          label="Purchase price (€)"
          value={money.purchasePrice}
          schema={moneySchema.shape.purchasePrice}
          nullable
          onValueChange={(purchasePrice) => setMoney({ purchasePrice })}
          message="Enter €0 or more, or leave this blank."
        />
        <FlatNumberField
          label="Yearly costs (€ / year)"
          value={money.yearlyCosts}
          schema={moneySchema.shape.yearlyCosts}
          nullable
          helper="Include Airbnb's fee, cleaning, electricity, water and internet."
          onValueChange={(yearlyCosts) => setMoney({ yearlyCosts })}
          message="Enter €0 or more, or leave this blank."
        />
        <FlatNumberField
          label="Own monthly rent (€ / month)"
          value={money.ownRent}
          schema={moneySchema.shape.ownRent}
          nullable
          helper="The long-term rent you know. Leave blank if unknown."
          onValueChange={(ownRent) => setMoney({ ownRent })}
          message="Enter €0 or more, or leave this blank."
        />
      </section>
    </form>
  );
}

function FieldLoading() {
  return (
    <div className="space-y-3">
      <Placeholder className="h-4 w-24" />
      <Placeholder className="h-10" />
    </div>
  );
}

/** Shown until the address of the page is read: the button of a phone or the card of a larger screen. */
export function FlatFormLoading({ wide = false }: { wide?: boolean }) {
  return (
    <div role="status">
      <span className="sr-only">Loading flat form…</span>
      <Placeholder className="h-11 rounded-lg md:hidden" />
      <div
        className={cn(
          "hidden gap-6 rounded-lg border bg-card p-5 md:grid",
          wide && "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-8",
        )}
      >
        <div className="space-y-5">
          <Placeholder className="h-5 w-28" />
          <div className="grid grid-cols-2 gap-4">
            <FieldLoading />
            <FieldLoading />
            <FieldLoading />
            <FieldLoading />
          </div>
          <Placeholder className="h-12" />
          <div className="space-y-2">
            <Placeholder className="h-4 w-28" />
            <div className="grid grid-cols-2 gap-x-4">
              {MAIN_AMENITIES.map((item) => (
                <div key={item} className="flex h-11 items-center">
                  <Placeholder className="h-4 w-28 max-w-full" />
                </div>
              ))}
            </div>
          </div>
          <Placeholder className="h-14" />
        </div>
        <div className={cn("space-y-5 border-t pt-6", wide && "lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8")}>
          <Placeholder className="h-5 w-28" />
          <Placeholder className="h-4 w-full max-w-64" />
          <FieldLoading />
          <FieldLoading />
          <FieldLoading />
        </div>
      </div>
    </div>
  );
}

/** One form instance: desktop card or the existing mobile Sheet primitive. */
export function FlatForm({ wide = false }: { wide?: boolean }) {
  const { flat } = useFlat();
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  if (!mobile)
    return (
      <div className="rounded-lg border bg-card p-5 text-card-foreground">
        <FormFields wide={wide} />
      </div>
    );

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="outline" className="h-11 w-full justify-between" />}>
        {flat.bedrooms === 0 ? "Studio" : `${flat.bedrooms} ${flat.bedrooms === 1 ? "bedroom" : "bedrooms"}`},{" "}
        {flat.guests} {flat.guests === 1 ? "guest" : "guests"}
        <SlidersHorizontal aria-hidden="true" />
      </SheetTrigger>
      <SheetContent side="right" className="gap-0 data-[side=right]:w-full sm:max-w-md">
        <SheetHeader className="border-b p-5 pr-12">
          <SheetTitle className="text-sm font-semibold">Edit your flat</SheetTitle>
          <SheetDescription className="text-[12.5px]">
            Your valid changes are saved as you type.
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
          <FormFields />
        </div>
        <SheetFooter className="border-t p-4">
          <SheetClose render={<Button className="h-11" />}>Done</SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
