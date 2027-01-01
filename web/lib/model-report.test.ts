import { readFileSync } from "node:fs";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, expect, test } from "vitest";

import {
  comparisonData,
  comparisonSummary,
  gainMeaning,
  modelReportSchema,
  parseFailures,
  precisePercent,
} from "./model-report";
import { loadAccuracy } from "./model-report.server";

const read = (name: string) => readFileSync(new URL(`../../${name}`, import.meta.url), "utf8");
const raw = JSON.parse(read("models/model_report.json"));
const report = modelReportSchema.parse(raw);
const final = JSON.parse(read("models/final_test.json"));
const notes = read("docs/failures.md");
const temporary: string[] = [];
afterEach(async () => {
  for (const path of temporary.splice(0)) {
    expect(dirname(resolve(path))).toBe(resolve(tmpdir()));
    expect(path.split(/[\\/]/).at(-1)).toMatch(/^roostworth-task65-/);
    await rm(path, { recursive: true, force: true });
  }
});
async function root() {
  const path = await mkdtemp(join(tmpdir(), "roostworth-task65-"));
  temporary.push(path);
  await mkdir(join(path, "models"));
  return path;
}

test("validates the real report and verifies all four versions against the frozen final results", () => {
  expect(report.example).toBe(false);
  expect(report.test_flats).toBe(final.flats);
  expect(report.model_version).toBe(final.model_version);
  const fields = {
    rate_eur: "rate_error_eur",
    rate_share: "rate_error_percent",
    nights: "nights_error_points",
    income_eur: "income_error_eur",
  } as const;
  for (const version of report.versions)
    for (const [key, field] of Object.entries(fields)) {
      const entry = version.errors[key as keyof typeof fields];
      for (const end of ["value", "low", "high"] as const) {
        const scale = key === "rate_share" || key === "nights" ? 100 : 1;
        expect(entry[end] * scale).toBeCloseTo(final.versions[version.version][field][end], 8);
      }
    }
});

test("chart intervals use the source endpoints without clipping errors above 100%", () => {
  const data = comparisonData(report);
  expect(data.map((entry) => entry.version)).toEqual([
    "baseline",
    "tirana_only",
    "other_cities",
    "other_cities_tuned",
  ]);
  expect(data.find((entry) => entry.inUse)?.version).toBe(report.shipped);
  for (const entry of data) {
    const source = report.versions.find((version) => version.version === entry.version)!.errors.rate_share;
    expect(entry.value).toBe(source.value);
    expect(entry.low).toBe(source.low);
    expect(entry.high).toBe(source.high);
    expect(entry.value - entry.error[0]).toBeCloseTo(source.low, 12);
    expect(entry.value + entry.error[1]).toBeCloseTo(source.high, 12);
  }
  expect(precisePercent(data[2].value)).toBe("130.25%");
});

test("keeps paired price improvement uncertainty and avoids a superiority claim", () => {
  expect(comparisonSummary(report)).toContain("lowest measured price error");
  expect(comparisonSummary(report)).toContain("a clear improvement has not been established");
  expect(gainMeaning(report.gain_over_baseline.nights)).toContain("supporting a reduction");
  expect(gainMeaning({ value: -1, low: -2, high: -0.5 })).toContain("larger errors");
  expect(gainMeaning({ value: 0, low: 0, high: 0 })).toContain("includes zero");
  const changed = { ...report, shipped: "other_cities" as const };
  expect(comparisonSummary(changed)).toContain("does not have the lowest");
});

test("reads all ten reviewed explanations verbatim and preserves the saved 99.3%", () => {
  const failures = parseFailures(notes, report)!;
  expect(failures).toHaveLength(10);
  expect(failures.map((entry) => entry.percentageError)).toEqual(
    final.worst_flats.map((entry: { rate_error_percent: number }) => entry.rate_error_percent),
  );
  for (const [index, entry] of failures.entries()) {
    expect(entry.reference).toBe(`F${String(index + 1).padStart(2, "0")}`);
    expect(entry.observed).toContain(String(report.worst_flats[index].baseline_rate));
    expect(notes).toContain(entry.interpretation.replace("only one of the ten", "**only one of the ten**"));
  }
  expect(failures[1].percentageError).toBe(99.3);
  expect(failures[5].direction).toBe("underestimated");
  expect(failures[5].absoluteError).toBe(116.51);
});

test.each([
  "",
  notes.replace("€38.86", "€38.85"),
  notes.replace("### F02:", "### F11:"),
  notes.replace("| F02 | centre", "| F02 | edge"),
  notes.replace("| €66.15 |", "| €0.00 |"),
  notes.replace("| F01 | edge |", "| F01 |"),
])("unavailable or mismatched findings never attach to the wrong flat", (source) => {
  expect(parseFailures(source, report)).toBeNull();
});

test.each([
  { ...raw, example: true },
  { ...raw, versions: [] },
  { ...raw, versions: [raw.versions[0], raw.versions[0], ...raw.versions.slice(2)] },
  { ...raw, coverage: { ...raw.coverage, rate: { value: 2, low: 0, high: 1 } } },
  { ...raw, zones: [raw.zones[0], raw.zones[0], raw.zones[0]] },
  { ...raw, worst_flats: raw.worst_flats.slice(1) },
  {
    ...raw,
    gain_over_baseline: { ...raw.gain_over_baseline, rate_share: { value: 0.1, low: 0.2, high: 0 } },
  },
])("rejects malformed or example reports instead of presenting replacement metrics", (value) => {
  expect(modelReportSchema.safeParse(value).success).toBe(false);
});

test("genuine zero values are preserved and signed gain intervals are valid", () => {
  const parsed = modelReportSchema.parse({
    ...raw,
    suspicious_calendars: { ...raw.suspicious_calendars, flagged: 0 },
  });
  expect(parsed.suspicious_calendars.flagged).toBe(0);
  expect(parsed.gain_over_baseline.rate_share.low).toBe(-0.008);
});

test("server loader reads the existing report and Task 64 notes", async () => {
  const state = await loadAccuracy();
  expect(state.status).toBe("ready");
  if (state.status !== "ready") throw new Error("report unavailable");
  expect(state.report).toEqual(report);
  expect(state.failures).toHaveLength(10);
});

test("missing model report has its own state and no metrics", async () => {
  expect(await loadAccuracy(await root())).toEqual({ status: "missing" });
});

test.each(["{", "{}", JSON.stringify({ ...raw, example: true })])(
  "malformed model report has no replacement metrics",
  async (source) => {
    const path = await root();
    await writeFile(join(path, "models/model_report.json"), source);
    expect(await loadAccuracy(path)).toEqual({ status: "malformed" });
  },
);

test("missing analysis does not hide a valid final report", async () => {
  const path = await root();
  await writeFile(join(path, "models/model_report.json"), JSON.stringify(raw));
  const state = await loadAccuracy(path);
  expect(state.status).toBe("ready");
  if (state.status !== "ready") throw new Error("report unavailable");
  expect(state.failures).toBeNull();
  expect(state.report).toEqual(report);
});
