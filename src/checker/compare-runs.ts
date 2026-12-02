// Compares repeated eval runs on the same commit and totals model cost (task L12).
// Pure functions so tests run on in-memory JSONL strings with no model calls.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export interface PredictionRow {
  solution: string;
  constraint: string;
  verdict: string;
}

export interface CallLogRow {
  promptTokens?: number | null;
  completionTokens?: number | null;
  costUsd?: number | null;
}

export interface RunSummaryInput {
  recall: number;
  unsureRate: number;
  wrongful: number;
  pass: boolean;
}

export interface ChangedPair {
  key: string;
  verdicts: string[];
}

export interface CostTotals {
  calls: number;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
}

export interface ComparisonReport {
  pairs: number;
  changedPairs: ChangedPair[];
  minRecall: number;
  maxRecall: number;
  minUnsureRate: number;
  maxUnsureRate: number;
  maxWrongful: number;
  allPassed: boolean;
}

export function parseJsonl<T>(text: string): T[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as T);
}

export function compareRuns(
  predictionRuns: PredictionRow[][],
  summaries: RunSummaryInput[],
): ComparisonReport {
  if (predictionRuns.length === 0 || summaries.length === 0) {
    throw new Error("At least one run is required.");
  }

  const byKey = new Map<string, string[]>();
  const runCount = predictionRuns.length;

  for (let r = 0; r < runCount; r++) {
    for (const row of predictionRuns[r]!) {
      const key = `${row.solution} ${row.constraint}`;
      let list = byKey.get(key);
      if (!list) {
        list = Array.from({ length: runCount }, () => "missing");
        byKey.set(key, list);
      }
      list[r] = row.verdict;
    }
  }

  const changedPairs: ChangedPair[] = [];
  for (const [key, verdicts] of byKey.entries()) {
    if (new Set(verdicts).size > 1) {
      changedPairs.push({ key, verdicts });
    }
  }
  changedPairs.sort((a, b) => a.key.localeCompare(b.key));

  const recalls = summaries.map((s) => s.recall);
  const unsures = summaries.map((s) => s.unsureRate);
  const wrongful = summaries.map((s) => s.wrongful);

  return {
    pairs: byKey.size,
    changedPairs,
    minRecall: Math.min(...recalls),
    maxRecall: Math.max(...recalls),
    minUnsureRate: Math.min(...unsures),
    maxUnsureRate: Math.max(...unsures),
    maxWrongful: Math.max(...wrongful),
    allPassed: summaries.every((s) => s.pass),
  };
}

export function sumCallLogCosts(rows: CallLogRow[]): CostTotals {
  let promptTokens = 0;
  let completionTokens = 0;
  let costUsd = 0;
  for (const row of rows) {
    promptTokens += row.promptTokens ?? 0;
    completionTokens += row.completionTokens ?? 0;
    costUsd += row.costUsd ?? 0;
  }
  return {
    calls: rows.length,
    promptTokens,
    completionTokens,
    costUsd,
  };
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  const dirs = process.argv.slice(2);
  if (dirs.length < 2) {
    console.error(
      "Usage: compare-runs.ts <run1-dir> <run2-dir> [<run3-dir> ...]",
    );
    process.exit(1);
  }
  const predictionRuns = dirs.map((d) =>
    parseJsonl<PredictionRow>(
      readFileSync(resolve(d, "predictions.jsonl"), "utf8"),
    ),
  );
  const summaries = dirs.map(
    (d) =>
      JSON.parse(
        readFileSync(resolve(d, "summary.json"), "utf8"),
      ) as RunSummaryInput,
  );
  const costs = dirs.map((d) =>
    sumCallLogCosts(
      parseJsonl<CallLogRow>(
        readFileSync(resolve(d, "call-log.jsonl"), "utf8"),
      ),
    ),
  );
  const report = compareRuns(predictionRuns, summaries);
  console.log(JSON.stringify({ report, costs }, null, 2));
}
