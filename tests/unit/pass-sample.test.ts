// The sample of the passes (T12, PA#4 rubric criterion 4): ceil(10%) of a lab's pass
// verdicts, drawn by the server at random with a fixed seed here, not the first ones.
import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "../../src/db/connection.ts";
import { migrate } from "../../src/db/migrate.ts";
import { finishJob } from "../../src/db/queue.ts";
import { drawPassSample, mulberry32 } from "../../src/db/sample.ts";
import { seedAccounts } from "../../src/db/seed.ts";

const AFTER = new Date("2026-12-02T12:00:00.000Z");
const QUEUE = { workerId: "w-sample", leaseSeconds: 60, maxAttempts: 3 };
let db: DatabaseSync;
let n = 0;

beforeEach(() => {
  db = openDatabase(":memory:");
  migrate(db);
  seedAccounts(db, "pw-sample");
  db.prepare(
    `INSERT INTO labs (id, class_id, title, statement_md, created_by, deadline)
     VALUES ('lab-s', 'class-a', 'Sort', '# Sort', 'u-ta-1', '2026-12-01T00:00:00Z')`,
  ).run();
  db.prepare(
    "INSERT INTO lab_constraints (lab_id, code, text, kind, deduction) VALUES ('lab-s', 'C1', 'Write a merge sort yourself.', 'semantic', 4)",
  ).run();
});

afterEach(() => db.close());

/** One judged submission of lab-s whose only verdict is a pass with no review item. */
function addPass(): void {
  const id = `sub-s-${++n}`;
  db.prepare(
    `INSERT INTO submissions (id, lab_id, student_id, source_code, status, locked_by, lease_until, attempts)
     VALUES (?, 'lab-s', 'u-st-1', 'int main() {}', 'running', ?, '2026-12-02T13:00:00.000Z', 1)`,
  ).run(id, QUEUE.workerId);
  const done = finishJob(db, QUEUE, {
    id,
    now: AFTER,
    outcome: {
      result: "accepted",
      tests: [{ position: 1, result: "passed", timeMs: 1 }],
    },
    results: [
      {
        constraintCode: "C1",
        verdict: "pass",
        decidedBy: "model",
        evidence: [],
        modelCall: null,
      },
    ],
    samplePass: () => false,
  });
  expect(done).toBe(true);
}

const passIds = () =>
  (
    db.prepare("SELECT id FROM verdicts ORDER BY id").all() as { id: number }[]
  ).map((r) => r.id);
const sampled = () =>
  (
    db
      .prepare(
        "SELECT verdict_id FROM review_items WHERE reason = 'sample' AND status = 'pending' ORDER BY verdict_id",
      )
      .all() as { verdict_id: number }[]
  ).map((r) => r.verdict_id);

describe("drawPassSample", () => {
  it("draws exactly ceil(10%) of the passes, the same ones for a fixed seed, not the first ones", () => {
    for (let i = 0; i < 23; i++) addPass();
    expect(drawPassSample(db, "lab-s", AFTER, mulberry32(42))).toBe(3);
    const first = sampled();
    expect(first).toHaveLength(3);
    expect(first).not.toEqual(passIds().slice(0, 3));

    // The same seed on the same lab draws the same passes.
    db.exec("DELETE FROM review_items");
    drawPassSample(db, "lab-s", AFTER, mulberry32(42));
    expect(sampled()).toEqual(first);
  });

  it("spreads over the whole lab: across seeds, every pass can be drawn", () => {
    for (let i = 0; i < 10; i++) addPass();
    const seen = new Set<number>();
    for (let seed = 1; seed <= 200; seed++) {
      db.exec("DELETE FROM review_items");
      drawPassSample(db, "lab-s", AFTER, mulberry32(seed));
      for (const id of sampled()) seen.add(id);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual(passIds());
  });

  it("adds nothing when called again, and tops up when new passes arrive", () => {
    for (let i = 0; i < 10; i++) addPass();
    const random = mulberry32(7);
    expect(drawPassSample(db, "lab-s", AFTER, random)).toBe(1);
    expect(drawPassSample(db, "lab-s", AFTER, random)).toBe(0);
    addPass(); // 11 passes: ceil(1.1) = 2
    expect(drawPassSample(db, "lab-s", AFTER, random)).toBe(1);
    expect(sampled()).toHaveLength(2);
  });

  it("draws nothing for a lab without passes, before the deadline, or while judging", () => {
    expect(drawPassSample(db, "lab-s", AFTER, mulberry32(1))).toBe(0);
    addPass();
    const before = new Date("2026-11-30T00:00:00.000Z");
    expect(drawPassSample(db, "lab-s", before, mulberry32(1))).toBe(0);
    db.prepare(
      "INSERT INTO submissions (id, lab_id, student_id, source_code) VALUES ('sub-q', 'lab-s', 'u-st-1', 'int main() {}')",
    ).run();
    expect(drawPassSample(db, "lab-s", AFTER, mulberry32(1))).toBe(0);
    expect(sampled()).toEqual([]);
  });
});
