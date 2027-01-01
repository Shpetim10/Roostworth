import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";

import { Accuracy } from "@/components/app/accuracy";
import type { Report } from "@/lib/report";

const example = JSON.parse(
  readFileSync(new URL("../../../api/examples/model_report.json", import.meta.url), "utf8"),
);
const report: Report = { ...example, example: false };

test("without a report the page says so and shows no figure", () => {
  const html = renderToStaticMarkup(<Accuracy results={null} />);
  expect(html).toContain('role="alert"');
  expect(html).toContain("Test results unavailable");
  expect(html.replace(/<svg.*?<\/svg>/g, "").replace(/<[^>]*>/g, "")).not.toMatch(/\d/);
});

test("without the pass marks and the reasons the rest stays", () => {
  const html = renderToStaticMarkup(<Accuracy results={{ report, marks: null, reasons: [] }} />);
  expect(html).not.toContain("marks we set beforehand");
  expect(html).toContain("The reasons in docs/failures.md could not be read.");
  expect(html).toContain("Our ten worst predictions");
  expect(html).toContain("7 of 123 look suspicious.");
});
