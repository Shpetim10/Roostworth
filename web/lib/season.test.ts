import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

import type { Season } from "./prediction";
import { compareSeasons, describeSummer, seasonSummary } from "./season";

const read = (name: string) =>
  JSON.parse(readFileSync(new URL(`../../api/examples/${name}.json`, import.meta.url), "utf8"));
const example: Season = read("season");

test("the summary names the lowest and the highest month with their ranges", () => {
  expect(seasonSummary(example, "income")).toBe(
    "Income over the year, EUR per month: lowest in February with €520, range €353 to €696; " +
      "highest in August with €1,395, range €949 to €1,869.",
  );
  expect(seasonSummary(example, "nights")).toContain("lowest in January with 37%, range 25% to 49%");
  expect(seasonSummary(example, "rate")).toContain("EUR per night: lowest in January with €48");
});

test("the usual rhythm is one sentence with a range, about all of Tirana", () => {
  expect(describeSummer({ share: 0.317, low: 0.289, high: 0.36, even_year: 0.252 })).toBe(
    "Across Tirana, about 32% of the booked nights in our data are in June to August (29% to 36%), " +
      "against 25% in an even year.",
  );
});

test("one sentence compares summer and winter, in either direction", () => {
  const [high, low] = [
    { low: 100, likely: 1500.4, high: 3000 },
    { low: 0, likely: 700, high: 2000 },
  ];
  expect(compareSeasons({ summer_income: high, winter_income: low })).toBe(
    "Summer, June to August, is predicted to bring more than winter, December to February: " +
      "€1,500 (€100 to €3,000) against €700 (€0 to €2,000).",
  );
  expect(compareSeasons({ summer_income: low, winter_income: high })).toContain("bring less than winter");
  expect(compareSeasons({ summer_income: low, winter_income: { ...low, likely: 700.3 } })).toContain(
    "bring as much as winter",
  );
});
