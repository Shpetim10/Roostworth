// Reads the result of the final test on the server. Next.js puts it into the page when it builds, so the page
// needs no prediction service. After the final test these files do not change.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { type Marks, marksSchema, reasonsFrom, type Report, reportSchema } from "./report";

export type Results = {
  report: Report;
  /** Null without models/final_test.json. */
  marks: Marks | null;
  /** One per worst flat, in the same order. Empty if docs/failures.md does not fit. */
  reasons: string[];
};

function read(root: string, path: string): string | null {
  try {
    return readFileSync(join(root, path), "utf8");
  } catch {
    return null;
  }
}

function readJson(root: string, path: string): unknown {
  try {
    return JSON.parse(read(root, path) ?? "null");
  } catch {
    return null;
  }
}

/** Null if the report is missing, damaged or made up. */
export function readResults(root = join(process.cwd(), "..")): Results | null {
  const report = reportSchema.safeParse(readJson(root, "models/model_report.json")).data;
  if (!report) return null;
  return {
    report,
    marks: marksSchema.safeParse(readJson(root, "models/final_test.json")).data ?? null,
    reasons: reasonsFrom(read(root, "docs/failures.md") ?? "", report.worst_flats.length),
  };
}
