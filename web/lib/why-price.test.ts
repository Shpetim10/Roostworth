import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

import { DEFAULT_FLAT } from "./flat";
import type { Prediction } from "./prediction";
import { priceSteps, priceSummary, stepName } from "./why-price";

const example: Prediction = JSON.parse(
  readFileSync(new URL("../../api/examples/predict.json", import.meta.url), "utf8"),
);

test("each step starts where the last one ended, and the chart ends at the shown price", () => {
  const steps = priceSteps(example, DEFAULT_FLAT);
  expect(steps).toHaveLength(9);
  expect(steps[0].from).toBe(example.base_rate);
  steps.slice(1).forEach((step, index) => expect(step.from).toBe(steps[index].to));
  steps.forEach((step) => expect(step.to - step.from).toBeCloseTo(step.euros, 9));
  expect(steps.at(-1)?.to).toBeCloseTo(example.rate.likely, 2);
});

test("an amenity the flat lacks is called so", () => {
  const flat = { ...DEFAULT_FLAT, amenities: ["washer" as const, "long_term_stays_allowed" as const] };
  expect(stepName("washer", flat)).toBe("Washer");
  expect(stepName("long term stays allowed", flat)).toBe("Long-term stays allowed");
  expect(stepName("free street parking", flat)).toBe("No free street parking");
  expect(stepName("tv", flat)).toBe("No TV");
  expect(stepName("wifi", flat)).toBe("No Wi-Fi");
  expect(stepName("bbq grill", flat)).toBe("No BBQ grill");
  expect(stepName("location", flat)).toBe("Location");
  expect(stepName("shortest stay (not given)", flat)).toBe("Shortest stay (not given)");
});

test("the summary is one sentence with both ends and the largest steps", () => {
  expect(priceSummary(example, DEFAULT_FLAT)).toBe(
    "From €46 per night for a typical Tirana flat to €55 for yours; the largest rise is location, +€5.2; " +
      "the largest fall is no free on-site parking, -€1.9.",
  );
  const onlyUp = { ...example, reasons: [{ label: "guests", euros: 9 }] };
  expect(priceSummary(onlyUp, DEFAULT_FLAT)).not.toContain("fall");
  expect(priceSummary({ ...example, reasons: [] }, DEFAULT_FLAT)).toBe(
    "From €46 per night for a typical Tirana flat to €55 for yours.",
  );
});
