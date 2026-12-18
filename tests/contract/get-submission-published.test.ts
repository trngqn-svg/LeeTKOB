// Contract tests for docs/contract/get-submission.md, section "After Publish" (T18).
// Expected values are copied from the contract on purpose: never import them from src/.
import type { DatabaseSync } from "node:sqlite";
import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.ts";
import { openDatabase } from "../../src/db/connection.ts";
import { migrate } from "../../src/db/migrate.ts";
import { seedAccounts } from "../../src/db/seed.ts";
import { createStore } from "../../src/store.ts";

const PASSWORD = "pw-contract-test";
const T0 = new Date("2026-12-15T09:00:00.000Z");
const SOURCE = [
  "#include <algorithm>",
  "int main() {",
  "  int a[3] = {3, 1, 2};",
  "  std::sort(a, a + 3);",
  "  for (int i = 0; i < 3; i++) {}",
  "}",
  "",
].join("\n");

const C1_TEXT = "Do not call `std::sort`.";
const C4_TEXT = "Allocate the buffer once.";
const LINE1 = { line: 1, text: "#include <algorithm>" };
const LINE3 = { line: 3, text: "int a[3] = {3, 1, 2};" };
const LINE4 = { line: 4, text: "std::sort(a, a + 3);" };
const LINE5 = { line: 5, text: "for (int i = 0; i < 3; i++) {}" };

const MIXED = "sub-mixed"; // accepted; C1 and C4 end as violations
const ALL = "sub-all"; // accepted; every constraint ends as a violation (14 points)
const WRONG = "sub-wrong"; // wrong_answer; constraints not checked (FAQ-04)

let db: DatabaseSync;
let app: ReturnType<typeof buildApp>;
const tokens: Record<string, string> = {};
let labId = "";
const constraintId: Record<string, number> = {};

beforeAll(async () => {
  db = openDatabase(":memory:");
  migrate(db);
  seedAccounts(db, PASSWORD);
  app = buildApp(createStore({ users: [], labs: [], now: () => T0 }), db);
  for (const [who, email] of [
    ["ta1", "ta1@leetkob.example"],
    ["student", "student1@leetkob.example"],
  ] as const) {
    const res = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email, password: PASSWORD },
    });
    tokens[who] = res.json().token;
  }
  labId = (
    await app.inject({
      method: "POST",
      url: "/classes/class-a/labs",
      headers: { authorization: `Bearer ${tokens.ta1}` },
      payload: {
        title: "Merge sort",
        statementMd: "# Sort",
        deadline: null,
        tests: [{ input: "1\n", expectedOutput: "1\n" }],
        constraints: [
          { text: C1_TEXT, deduction: 5 },
          { text: "Use recursion for the merge step.", deduction: 4 },
          { text: "Keep the merge in its own function.", deduction: 3 },
          { text: C4_TEXT, deduction: 2 },
        ],
      },
    })
  ).json().id;
  for (const row of db
    .prepare("SELECT id, code FROM lab_constraints WHERE lab_id = ?")
    .all(labId) as { id: number; code: string }[]) {
    constraintId[row.code] = row.id;
  }

  // The worker's and the TA's rows, written as the worker and POST /review-items/{id}/decision would.
  const sub = db.prepare(`
    INSERT INTO submissions (id, lab_id, student_id, source_code, status, judge_result,
                             judge_detail, created_at, started_at, finished_at)
    VALUES (?, ?, 'u-st-1', ?, 'judged', ?, ?, '2026-12-15T08:00:00.000Z',
            '2026-12-15T08:00:01.000Z', '2026-12-15T08:00:03.000Z')`);
  sub.run(MIXED, labId, SOURCE, "accepted", '{"tests":[]}');
  sub.run(ALL, labId, SOURCE, "accepted", '{"tests":[]}');
  sub.run(WRONG, labId, SOURCE, "wrong_answer", '{"tests":[]}');

  const verdict = db.prepare(`
    INSERT INTO verdicts (submission_id, constraint_id, verdict, decided_by, reason_code, evidence)
    VALUES (?, ?, ?, ?, ?, ?)`);
  const item = db.prepare(`
    INSERT INTO review_items (verdict_id, lab_id, reason, status, final_verdict,
                              final_evidence, note, reviewed_by, reviewed_at)
    VALUES (?, ?, ?, 'reviewed', ?, ?, 'TA note', 'u-ta-1', '2026-12-16T09:00:00.000Z')`);
  function judge(
    submission: string,
    code: string,
    pipeline: ["pass" | "violation" | "unsure", object[]],
    review:
      | ["violation" | "unsure" | "sample", "pass" | "violation", object[]]
      | null,
  ) {
    const [v, evidence] = pipeline;
    const id = verdict.run(
      submission,
      constraintId[code] ?? 0,
      v,
      v === "unsure" ? "fallback" : "model",
      v === "unsure" ? "model_off" : null,
      JSON.stringify(evidence),
    ).lastInsertRowid;
    if (review) {
      const [reason, final, finalEvidence] = review;
      item.run(
        id,
        labId,
        reason,
        final,
        final === "violation" ? JSON.stringify(finalEvidence) : null,
      );
    }
  }
  // C1: violation the TA keeps, with only one of the pipeline's two lines.
  judge(
    MIXED,
    "C1",
    ["violation", [LINE1, LINE4]],
    ["violation", "violation", [LINE4]],
  );
  // C2: violation the TA overrules to pass.
  judge(MIXED, "C2", ["violation", [LINE5]], ["violation", "pass", []]);
  // C3: pass in the 10% sample, kept as pass.
  judge(MIXED, "C3", ["pass", []], ["sample", "pass", []]);
  // C4: unsure the TA decides as a violation.
  judge(MIXED, "C4", ["unsure", []], ["unsure", "violation", [LINE3]]);
  for (const code of ["C1", "C2", "C3", "C4"]) {
    judge(
      ALL,
      code,
      ["violation", [LINE4]],
      ["violation", "violation", [LINE4]],
    );
  }
});

function getSubmission(id: string, token: string) {
  return app.inject({
    method: "GET",
    url: `/submissions/${id}`,
    headers: { authorization: `Bearer ${token}` },
  });
}

async function published(id: string, token = tokens.student ?? "") {
  const res = await getSubmission(id, token);
  expect(res.statusCode).toBe(200);
  return res.json().published;
}

describe("before Publish", () => {
  it("published is null, even with every review decided", async () => {
    expect(await published(MIXED)).toBeNull();
    expect(await published(WRONG)).toBeNull();
  });
});

describe("after Publish", () => {
  beforeAll(() => {
    // As POST /labs/{labId}/publish leaves the lab.
    db.prepare(
      "INSERT INTO publications (lab_id, published_at, published_by, marks_published) VALUES (?, ?, ?, ?)",
    ).run(labId, "2026-12-21T09:00:00.000Z", "u-ta-1", 3);
    db.prepare("UPDATE labs SET status = 'published' WHERE id = ?").run(labId);
  });

  it("holds the mark and each final violation, in the lab's constraint order", async () => {
    expect(await published(MIXED)).toEqual({
      publishedAt: "2026-12-21T09:00:00.000Z",
      appealDeadline: "2026-12-28T09:00:00.000Z",
      baseMark: 10,
      mark: 3,
      deductions: [
        {
          constraintCode: "C1",
          text: C1_TEXT,
          deduction: 5,
          evidence: [LINE4],
          removed: false,
          appeal: null,
        },
        {
          constraintCode: "C4",
          text: C4_TEXT,
          deduction: 2,
          evidence: [LINE3],
          removed: false,
          appeal: null,
        },
      ],
    });
  });

  it("never goes below 0 when the deductions add up to more than 10", async () => {
    const p = await published(ALL);
    expect(p.baseMark).toBe(10);
    expect(p.deductions).toHaveLength(4);
    expect(p.mark).toBe(0);
  });

  it("gives a submission that is not accepted 0, with no deduction (FAQ-04)", async () => {
    expect(await published(WRONG)).toMatchObject({
      baseMark: 0,
      mark: 0,
      deductions: [],
    });
  });

  it("gives a TA the same answer as the student", async () => {
    const asStudent = (await getSubmission(MIXED, tokens.student ?? "")).json();
    const asTa = (await getSubmission(MIXED, tokens.ta1 ?? "")).json();
    expect(asTa).toEqual(asStudent);
  });

  it("never shows a verdict, an unsure, the sample, a review note or who reviewed", async () => {
    const text = (await getSubmission(MIXED, tokens.student ?? "")).body;
    for (const word of [
      "verdict",
      "finalVerdict",
      "unsure",
      "sample",
      "note",
      "reviewedBy",
      "reason",
    ]) {
      expect(text).not.toContain(`"${word}`);
    }
    expect(text).not.toContain("TA note");
  });
});
