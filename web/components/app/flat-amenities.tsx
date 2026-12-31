"use client";

import { useId } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { type Amenity, AMENITY_LABELS } from "@/lib/flat";

export const MAIN_AMENITIES: Amenity[] = [
  "wifi",
  "air_conditioning",
  "washer",
  "kitchen",
  "heating",
  "free_parking_on_premises",
];

export function Amenities({
  items,
  selected,
  onChange,
  title,
}: {
  items: readonly Amenity[];
  selected: Amenity[];
  onChange: (amenities: Amenity[]) => void;
  title: string;
}) {
  const prefix = useId();
  return (
    <FieldSet className="gap-2">
      <FieldLegend variant="label" className="text-sm font-normal">
        {title}
      </FieldLegend>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1">
        {items.map((amenity) => (
          <Field key={amenity} orientation="horizontal" className="min-h-10 gap-2">
            <Checkbox
              id={`${prefix}-${amenity}`}
              checked={selected.includes(amenity)}
              onCheckedChange={(checked) => {
                onChange(checked ? [...selected, amenity] : selected.filter((item) => item !== amenity));
              }}
            />
            <FieldLabel
              htmlFor={`${prefix}-${amenity}`}
              className="items-center self-stretch text-sm font-normal"
            >
              {AMENITY_LABELS[amenity]}
            </FieldLabel>
          </Field>
        ))}
      </div>
    </FieldSet>
  );
}
