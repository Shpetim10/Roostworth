import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import { modelReportSchema, parseFailures, type FailureNote, type ModelReport } from "./model-report";

export type AccuracyState =
  | { status: "ready"; report: ModelReport; failures: FailureNote[] | null }
  | { status: "missing" | "malformed" | "unavailable" };

/** Runtime server read, so a missing report never breaks the build or supplies replacement metrics. */
export async function loadAccuracy(root = resolve(process.cwd(), "..")): Promise<AccuracyState> {
  let source: string;
  try {
    source = await readFile(join(root, "models/model_report.json"), "utf8");
  } catch (error) {
    return {
      status:
        error && typeof error === "object" && "code" in error && error.code === "ENOENT"
          ? "missing"
          : "unavailable",
    };
  }
  let report: ModelReport;
  try {
    report = modelReportSchema.parse(JSON.parse(source));
  } catch {
    return { status: "malformed" };
  }
  let failures: FailureNote[] | null = null;
  try {
    failures = parseFailures(await readFile(join(root, "docs/failures.md"), "utf8"), report);
  } catch {
    /* Keep the verified report usable when its separate reviewed analysis is unavailable. */
  }
  return { status: "ready", report, failures };
}
