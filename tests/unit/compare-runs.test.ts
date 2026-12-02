// Repeated-run comparison and cost-sum tests (task L12).
import { describe, expect, it } from "vitest";
import {
  compareRuns,
  parseJsonl,
  sumCallLogCosts,
} from "../../src/checker/compare-runs.ts";

describe("compareRuns", () => {
  it("finds changed verdicts and min/max recall and unsureRate across 3 runs", () => {
    const run1 = [
      { solution: "a/s01", constraint: "C1", verdict: "pass" },
      { solution: "a/s02", constraint: "C2", verdict: "violation" },
    ];
    const run2 = [
      { solution: "a/s01", constraint: "C1", verdict: "pass" },
      { solution: "a/s02", constraint: "C2", verdict: "unsure" },
    ];
    const run3 = [
      { solution: "a/s01", constraint: "C1", verdict: "pass" },
      { solution: "a/s02", constraint: "C2", verdict: "violation" },
    ];

    const report = compareRuns(
      [run1, run2, run3],
      [
        { recall: 1.0, unsureRate: 0.0, wrongful: 0, pass: true },
        { recall: 0.91, unsureRate: 0.05, wrongful: 0, pass: true },
        { recall: 0.97, unsureRate: 0.01, wrongful: 0, pass: true },
      ],
    );

    expect(report.pairs).toBe(2);
    expect(report.changedPairs).toEqual([
      { key: "a/s02 C2", verdicts: ["violation", "unsure", "violation"] },
    ]);
    expect(report.minRecall).toBe(0.91);
    expect(report.maxRecall).toBe(1.0);
    expect(report.minUnsureRate).toBe(0.0);
    expect(report.maxUnsureRate).toBe(0.05);
    expect(report.allPassed).toBe(true);
  });

  it("sums tokens and list-price cost from call-log JSONL", () => {
    const rows = parseJsonl<{
      promptTokens: number | null;
      completionTokens: number | null;
      costUsd: number;
    }>(
      [
        JSON.stringify({
          promptTokens: 800,
          completionTokens: 40,
          costUsd: 0.0001,
        }),
        JSON.stringify({
          promptTokens: null,
          completionTokens: null,
          costUsd: 0,
        }),
        JSON.stringify({
          promptTokens: 900,
          completionTokens: 50,
          costUsd: 0.00011,
        }),
      ].join("\n"),
    );

    const totals = sumCallLogCosts(rows);
    expect(totals.calls).toBe(3);
    expect(totals.promptTokens).toBe(1700);
    expect(totals.completionTokens).toBe(90);
    expect(totals.costUsd).toBeCloseTo(0.00021, 8);
  });
});
