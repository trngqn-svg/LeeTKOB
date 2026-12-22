// Contract tests for docs/contract/list-lab-submissions.md.
// Expected values are copied from the contract on purpose: never import them from src/.
import type { DatabaseSync } from "node:sqlite";
import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.ts";
import { openDatabase } from "../../src/db/connection.ts";
import { migrate } from "../../src/db/migrate.ts";
import { seedAccounts } from "../../src/db/seed.ts";
import { createStore } from "../../src/store.ts";

const CONTRACT = {
  unauthenticated: [401, "Authentication required"],
  "role-not-allowed": [403, "Your role may not do this"],
  "lab-not-found": [404, "Lab not found"],
} as const;

const PASSWORD = "pw-contract-test";
const T0 = new Date("2026-12-15T09:00:00.000Z");
const SOURCE = "#include <iostream>\nint main() { std::cout << 1; }\n";

let db: DatabaseSync;
let app: ReturnType<typeof buildApp>;
const tokens: Record<string, string> = {};
let labA = ""; // class-a
let labB = ""; // class-b

beforeAll(async () => {
  db = openDatabase(":memory:");
  migrate(db);
  seedAccounts(db, PASSWORD);
  app = buildApp(createStore({ users: [], labs: [], now: () => T0 }), db);
  for (const [who, email] of [
    ["ta1", "ta1@leetkob.example"],
    ["ta2", "ta2@leetkob.example"],
    ["student", "student1@leetkob.example"],
    ["student2", "student2@leetkob.example"],
    ["admin", "admin@leetkob.example"],
  ] as const) {
    const res = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email, password: PASSWORD },
    });
    tokens[who] = res.json().token;
  }
  const body = {
    title: "Merge sort",
    statementMd: "# Sort",
    deadline: null,
    tests: [{ input: "1\n", expectedOutput: "1\n" }],
    constraints: [{ text: "Do not call `std::sort`.", deduction: 3 }],
  };
  for (const [ta, classId] of [
    ["ta1", "class-a"],
    ["ta2", "class-b"],
  ] as const) {
    const res = await app.inject({
      method: "POST",
      url: `/classes/${classId}/labs`,
      headers: { authorization: `Bearer ${tokens[ta]}` },
      payload: body,
    });
    if (classId === "class-a") labA = res.json().id;
    else labB = res.json().id;
  }

  // The worker's states, written as the worker would.
  const insert = db.prepare(`
    INSERT INTO submissions (id, lab_id, student_id, source_code, status, judge_result,
                             judge_detail, created_at, finished_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  insert.run(
    "sub-1-old",
    labA,
    "u-st-1",
    SOURCE,
    "judged",
    "accepted",
    '{"tests":[]}',
    "2026-12-15T08:00:00.000Z",
    "2026-12-15T08:00:03.000Z",
  );
  insert.run(
    "sub-1-new",
    labA,
    "u-st-1",
    SOURCE,
    "queued",
    null,
    null,
    "2026-12-15T08:30:00.000Z",
    null,
  );
  insert.run(
    "sub-2",
    labA,
    "u-st-2",
    SOURCE,
    "failed",
    null,
    null,
    "2026-12-15T08:10:00.000Z",
    "2026-12-15T08:12:00.000Z",
  );
});

// null sends no Authorization header.
function list(labId: string, token: string | null) {
  return app.inject({
    method: "GET",
    url: `/labs/${labId}/submissions`,
    headers: token === null ? {} : { authorization: `Bearer ${token}` },
  });
}

type Res = Awaited<ReturnType<typeof list>>;

function expectProblem(res: Res, slug: keyof typeof CONTRACT, labId: string) {
  const [status, title] = CONTRACT[slug];
  expect(res.statusCode).toBe(status);
  expect(res.headers["content-type"]).toMatch(/^application\/problem\+json/);
  const body = res.json();
  expect(body).toMatchObject({
    type: `https://leetkob.example/problems/${slug}`,
    title,
    status,
    instance: `/labs/${labId}/submissions`,
  });
  expect(typeof body.detail).toBe("string");
  return body;
}

function expect200(res: Res) {
  expect(res.statusCode).toBe(200);
  expect(res.headers["content-type"]).toMatch(/^application\/json/);
  expect(res.headers["cache-control"]).toBe("private, no-store");
  return res.json();
}

describe("200", () => {
  it("gives a student only their own submissions, newest first", async () => {
    expect(expect200(await list(labA, tokens.student ?? ""))).toEqual({
      submissions: [
        {
          id: "sub-1-new",
          studentId: "u-st-1",
          status: "queued",
          judgeResult: null,
          createdAt: "2026-12-15T08:30:00.000Z",
          finishedAt: null,
        },
        {
          id: "sub-1-old",
          studentId: "u-st-1",
          status: "judged",
          judgeResult: "accepted",
          createdAt: "2026-12-15T08:00:00.000Z",
          finishedAt: "2026-12-15T08:00:03.000Z",
        },
      ],
    });
    expect(expect200(await list(labA, tokens.student2 ?? ""))).toEqual({
      submissions: [
        {
          id: "sub-2",
          studentId: "u-st-2",
          status: "failed",
          judgeResult: null,
          createdAt: "2026-12-15T08:10:00.000Z",
          finishedAt: "2026-12-15T08:12:00.000Z",
        },
      ],
    });
  });

  it("gives a TA of the class every student's submissions, newest first", async () => {
    const body = expect200(await list(labA, tokens.ta1 ?? ""));
    expect(body.submissions.map((s: { id: string }) => s.id)).toEqual([
      "sub-1-new",
      "sub-2",
      "sub-1-old",
    ]);
  });

  it("reports stored usage only to a class TA and keeps prompts private", async () => {
    const constraint = db
      .prepare("SELECT id FROM lab_constraints WHERE lab_id=?")
      .get(labA)!.id;
    if (typeof constraint !== "number")
      throw Error("Missing fixture constraint");
    db.prepare(
      "INSERT INTO model_calls(submission_id,constraint_id,provider,model,prompt,latency_ms,cost_usd,outcome) VALUES ('sub-1-old',?,'fake','demo','private-marker',10,0.004,'ok')",
    ).run(constraint);
    db.prepare(
      "INSERT INTO verdicts(submission_id,constraint_id,verdict,decided_by,reason_code) VALUES ('sub-1-old',?,'unsure','fallback','cost_cap')",
    ).run(constraint);
    const ta = await list(labA, tokens.ta1 ?? "");
    expect(ta.body).not.toContain("private-marker");
    const rows = expect200(ta).submissions;
    expect(rows[2]).toMatchObject({
      modelCalls: 1,
      modelCostUsd: 0.004,
      cappedChecks: 1,
    });
    expect(rows[0]).toMatchObject({
      modelCalls: 0,
      modelCostUsd: 0,
      cappedChecks: 0,
    });
    const student = await list(labA, tokens.student ?? "");
    expect(student.body).not.toMatch(
      /modelCalls|modelCostUsd|cappedChecks|private-marker/,
    );
  });
  it("answers an empty list when there is no submission", async () => {
    expect(expect200(await list(labB, tokens.ta2 ?? ""))).toEqual({
      submissions: [],
    });
  });

  it("never carries source code, test details, a verdict or a mark", async () => {
    const text = (await list(labA, tokens.ta1 ?? "")).body;
    for (const word of [
      "sourceCode",
      "judgeDetail",
      "tests",
      "verdict",
      "mark",
      "published",
    ]) {
      expect(text).not.toContain(`"${word}`);
    }
  });
});

describe("errors", () => {
  it("401 for no token and an unknown token", async () => {
    expectProblem(await list(labA, null), "unauthenticated", labA);
    expectProblem(await list(labA, "nope"), "unauthenticated", labA);
  });

  it("403 for an admin, naming the roles that may list submissions", async () => {
    const body = expectProblem(
      await list(labA, tokens.admin ?? ""),
      "role-not-allowed",
      labA,
    );
    expect(body.requiredRole).toEqual(["ta", "student"]);
  });

  it("404 alike for a lab of another class and a lab that does not exist", async () => {
    const otherTa = expectProblem(
      await list(labA, tokens.ta2 ?? ""),
      "lab-not-found",
      labA,
    );
    const otherStudent = expectProblem(
      await list(labB, tokens.student ?? ""),
      "lab-not-found",
      labB,
    );
    const missing = expectProblem(
      await list("lab-zzz", tokens.student ?? ""),
      "lab-not-found",
      "lab-zzz",
    );
    expect(otherTa.detail).toBe(missing.detail);
    expect(otherStudent.detail).toBe(missing.detail);
  });

  it("checks authentication, then the role, then the lab", async () => {
    expectProblem(await list("lab-zzz", null), "unauthenticated", "lab-zzz");
    expectProblem(
      await list("lab-zzz", tokens.admin ?? ""),
      "role-not-allowed",
      "lab-zzz",
    );
  });
});
