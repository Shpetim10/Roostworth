"use client";

import { useId } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import type { Flat } from "@/lib/flat";

type Amenity = Flat["amenities"][number];
export const MAIN_AMENITIES: Amenity[] = [
  "wifi",
  "air_conditioning",
  "washer",
  "kitchen",
  "heating",
  "free_parking_on_premises",
];
const LABELS: Record<Amenity, string> = {
  wifi: "Wi-Fi",
  air_conditioning: "Air conditioning",
  heating: "Heating",
  tv: "TV",
  kitchen: "Kitchen",
  washer: "Washer",
  dryer: "Dryer",
  dishwasher: "Dishwasher",
  microwave: "Microwave",
  oven: "Oven",
  coffee_maker: "Coffee maker",
  hair_dryer: "Hair dryer",
  iron: "Iron",
  dedicated_workspace: "Dedicated workspace",
  elevator: "Elevator",
  private_entrance: "Private entrance",
  patio_or_balcony: "Patio or balcony",
  backyard: "Backyard",
  bbq_grill: "BBQ grill",
  pool: "Pool",
  gym: "Gym",
  bathtub: "Bathtub",
  indoor_fireplace: "Indoor fireplace",
  free_parking_on_premises: "Free on-site parking",
  paid_parking_on_premises: "Paid on-site parking",
  free_street_parking: "Free street parking",
  crib: "Crib",
  high_chair: "High chair",
  pets_allowed: "Pets allowed",
  long_term_stays_allowed: "Long-term stays allowed",
};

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
              {LABELS[amenity]}
            </FieldLabel>
          </Field>
        ))}
      </div>
    </FieldSet>
  );
}
