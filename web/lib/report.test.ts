import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";

import { describeSize } from "./flat";
import {
  chartSummary,
  chartTitle,
  describeLeads,
  describeWorstZone,
  reasonsFrom,
  type Report,
  reportSchema,
  verdict,
} from "./report";
import { readResults } from "./report-files";

const text = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const example: Report = JSON.parse(text("api/examples/model_report.json"));
const report: Report = { ...example, example: false };

/** The example report in which this version has this price error. */
const withError = (version: string, value: number): Report => ({
  ...report,
  versions: report.versions.map((result) =>
    result.version === version
      ? { ...result, errors: { ...result.errors, rate_share: { value, low: value, high: value } } }
      : result,
  ),
});

/** A folder like the repository, with only these files. */
async function folder(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), "roostworth-"));
  await Promise.all(["models", "docs"].map((name) => mkdir(join(root, name))));
  for (const [path, content] of Object.entries(files)) writeFileSync(join(root, path), content);
  return root;
}

test("the headline follows from the numbers and never says more than probably", () => {
  expect(chartTitle(report)).toBe("Learning from other cities, then adapting to Tirana, probably works best");
  expect(chartTitle(withError("tirana_only", 0.1))).toBe("“Tirana only” had the smallest price error");
  // With the same error the simpler version wins.
  expect(chartTitle(withError("baseline", 0.224))).toBe("“Simple rule” had the smallest price error");
});

test("a lead whose interval includes zero can be luck", () => {
  expect(verdict({ value: 1.7, low: -0.8, high: 4.9 })).toBe("Can be luck");
  expect(verdict({ value: 1.7, low: 0, high: 4.9 })).toBe("Can be luck");
  expect(verdict({ value: 1.7, low: 0.1, high: 4.9 })).toBe("Probably better");
  expect(verdict({ value: -2, low: -3, high: -1 })).toBe("Probably worse");

  expect(describeLeads(report)).toBe(
    "The price error of the app is 3.5 points smaller than that of the simple rule (0.9 to 6.3) and " +
      "1.9 points smaller than that of Tirana only (-0.4 to 4.0). The lead over Tirana only can still be luck.",
  );
  const sure = { ...report, gain_over_tirana_only: report.gain_over_baseline };
  expect(describeLeads(sure)).not.toContain("luck");
  const unsure = { ...report, gain_over_baseline: report.gain_over_tirana_only };
  expect(describeLeads(unsure)).toContain(
    "The lead over the simple rule and over Tirana only can still be luck.",
  );
});

test("the chart and the weakest zone in one sentence", () => {
  expect(chartSummary(report)).toBe(
    "Average price error, in percent of the real price: Simple rule 25.9% (20.7% to 32.4%); " +
      "Tirana only 24.3% (19.4% to 30.4%); Other cities, not adapted 23.8% (19.0% to 29.7%); " +
      "Other cities, adapted to Tirana 22.4% (17.9% to 28.0%).",
  );
  expect(describeWorstZone(report)).toMatch(/^The model is weakest in the edge zone: on average .* flats\.$/);
});

test("a flat without known bedrooms or guests is called so", () => {
  expect(describeSize({ bedrooms: 0, guests: 1 })).toBe("Studio, 1 guest");
  expect(describeSize({ bedrooms: 1, guests: 4 })).toBe("1 bedroom, 4 guests");
  expect(describeSize({ bedrooms: null, guests: null })).toBe("Bedrooms not known, guests not known");
});

test("without reasons for every flat, in order, there are none", () => {
  const table =
    "| | Flat | Why |\n| --- | --- | --- |\n| 1 | small | Too cheap. |\n| 2 | large | Too dear. |\n";
  expect(reasonsFrom(table, 2)).toEqual(["Too cheap.", "Too dear."]);
  expect(reasonsFrom(table, 3)).toEqual([]);
  expect(reasonsFrom(table.replace("| 2 |", "| 3 |"), 2)).toEqual([]);
  expect(reasonsFrom("", 2)).toEqual([]);
});

test("each reason in docs/failures.md stands at the flat of the report", () => {
  const results = readResults(join(process.cwd(), ".."));
  expect(results?.marks).not.toBeNull();
  expect(results?.reasons).toHaveLength(10);
  const described = [...text("docs/failures.md").matchAll(/^\| \d+ \| ([^|]+) \| (\d+) \| (\d+) /gm)];
  results?.report.worst_flats.forEach((flat, index) => {
    const [, size, real, predicted] = described[index];
    expect(size).toBe(`${describeSize(flat)}, ${flat.distance_zone}`);
    expect(Math.abs(Number(real) - flat.real_rate)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(Number(predicted) - flat.predicted_rate.likely)).toBeLessThanOrEqual(0.5);
  });
});

test("a missing, damaged or made-up report gives no result", async () => {
  expect(readResults(await folder({}))).toBeNull();
  expect(readResults(await folder({ "models/model_report.json": '{"example": fal' }))).toBeNull();
  expect(readResults(await folder({ "models/model_report.json": JSON.stringify(example) }))).toBeNull();
  const short = { ...report, versions: report.versions.slice(1) };
  expect(readResults(await folder({ "models/model_report.json": JSON.stringify(short) }))).toBeNull();
});

test("the report is enough on its own, and a dry run is not a result", async () => {
  const files = { "models/model_report.json": JSON.stringify(report) };
  expect(readResults(await folder(files))).toEqual({ report, marks: null, reasons: [] });
  const dryRun = { ...JSON.parse(text("models/final_test.json")), dry_run: true };
  const withDryRun = await folder({ ...files, "models/final_test.json": JSON.stringify(dryRun) });
  expect(readResults(withDryRun)?.marks).toBeNull();
});

test("the schema reads every field of the real report", () => {
  const real = JSON.parse(text("models/model_report.json"));
  expect(reportSchema.parse(real)).toEqual(real);
});
