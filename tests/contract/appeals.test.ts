// Contract tests for docs/contract/create-appeal.md, list-lab-appeals.md and
// appeal-decision.md, and the appeal part of get-submission.md (T19).
// Expected values are copied from the contracts on purpose: never import them from src/.
import type { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.ts";
import { openDatabase } from "../../src/db/connection.ts";
import { migrate } from "../../src/db/migrate.ts";
import { seedAccounts } from "../../src/db/seed.ts";
import { createStore } from "../../src/store.ts";

const CONTRACT = {
  "invalid-query": [400, "Query parameter is invalid"],
  unauthenticated: [401, "Authentication required"],
  "role-not-allowed": [403, "Your role may not do this"],
  "submission-not-found": [404, "Submission not found"],
  "lab-not-found": [404, "Lab not found"],
  "appeal-not-found": [404, "Appeal not found"],
  "lab-not-published": [409, "The lab is not published yet"],
  "appeal-window-closed": [409, "The appeal window has closed"],
  "appeal-exists": [409, "This deduction was already appealed"],
  "appeal-already-decided": [409, "The appeal is already decided"],
  "payload-too-large": [413, "Request body is too large"],
  "unsupported-media-type": [415, "Unsupported media type"],
  "validation-failed": [422, "Request body is invalid"],
} as const;

const PASSWORD = "pw-contract-test";
const T0 = new Date("2026-12-22T08:00:00.000Z");
const PUBLISHED = "2026-12-21T09:00:00.000Z";
const REASON = "Line 4 is my own sort, not the library's.";
const TA_REASON = "Line 4 calls std::sort on the whole array.";
const PIPELINE_LINE = { line: 1, text: "#include <algorithm>" };
const TA_LINE = { line: 4, text: "std::sort(a, a + 3);" };

let db: DatabaseSync;
let app: ReturnType<typeof buildApp>;
let clock = T0;
const tokens: Record<string, string> = {};

beforeAll(async () => {
  db = openDatabase(":memory:");
  migrate(db);
  seedAccounts(db, PASSWORD);
  app = buildApp(createStore({ users: [], labs: [], now: () => clock }), db);
  for (const [who, email] of [
    ["ta1", "ta1@leetkob.example"],
    ["ta2", "ta2@leetkob.example"],
    ["student1", "student1@leetkob.example"],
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
});

afterAll(async () => {
  await app.close();
  db.close();
});

let next = 0;
/**
 * A lab of class-a with C1 (3 points), C2 (4) and C3 (2), and one submission of student 2,
 * as the worker, the TA's decisions and Publish leave them: C1 and C2 end as violations,
 * C3 is a violation the TA overruled to pass.
 */
function fixture({
  publishedAt = PUBLISHED as string | null,
  judgeResult = "accepted",
  deductions = [3, 4, 2],
} = {}) {
  const n = ++next;
  const labId = `lab-${n}`;
  const subId = `sub-${n}`;
  db.prepare(
    `INSERT INTO labs (id, class_id, title, statement_md, status, created_by)
     VALUES (?, 'class-a', 'Lab', '# Lab', ?, 'u-ta-1')`,
  ).run(labId, publishedAt === null ? "open" : "published");
  db.prepare(
    `INSERT INTO submissions (id, lab_id, student_id, source_code, status, judge_result, judge_detail)
     VALUES (?, ?, 'u-st-2', 'int main() {}', 'judged', ?, '{"tests":[]}')`,
  ).run(subId, labId, judgeResult);
  deductions.forEach((deduction, i) => {
    const constraint = db
      .prepare(
        "INSERT INTO lab_constraints (lab_id, code, text, kind, deduction) VALUES (?, ?, 'Rule.', 'semantic', ?)",
      )
      .run(labId, `C${i + 1}`, deduction).lastInsertRowid;
    const verdict = db
      .prepare(
        `INSERT INTO verdicts (submission_id, constraint_id, verdict, decided_by, evidence)
         VALUES (?, ?, 'violation', 'model', ?)`,
      )
      .run(subId, constraint, JSON.stringify([PIPELINE_LINE])).lastInsertRowid;
    const pass = i === 2;
    db.prepare(
      `INSERT INTO review_items (verdict_id, lab_id, reason, status, final_verdict,
                                 final_evidence, reviewed_by, reviewed_at)
       VALUES (?, ?, 'violation', 'reviewed', ?, ?, 'u-ta-1', '2026-12-20T09:00:00.000Z')`,
    ).run(
      verdict,
      labId,
      pass ? "pass" : "violation",
      pass ? null : JSON.stringify([TA_LINE]),
    );
  });
  if (publishedAt !== null) {
    db.prepare(
      "INSERT INTO publications (lab_id, published_at, published_by, marks_published) VALUES (?, ?, 'u-ta-1', 1)",
    ).run(labId, publishedAt);
  }
  return { labId, subId };
}

interface Call {
  who?: string | null;
  body?: unknown;
  rawBody?: string;
  contentType?: string;
}

function post(
  url: string,
  { who = null, body = null, rawBody, contentType = "application/json" }: Call,
) {
  const headers: Record<string, string> = {};
  if (who !== null) headers.authorization = `Bearer ${tokens[who] ?? who}`;
  // null means "send no body".
  const payload = rawBody ?? (body === null ? undefined : JSON.stringify(body));
  if (payload !== undefined) headers["content-type"] = contentType;
  return app.inject({ method: "POST", url, headers, payload });
}

const appealUrl = (subId: string) => `/submissions/${subId}/appeals`;
const decisionUrl = (id: number | string) => `/appeals/${id}/decision`;

const appeal = (subId: string, call: Call = {}) =>
  post(appealUrl(subId), {
    who: "student2",
    body: { constraintCode: "C1", reason: REASON },
    ...call,
  });

const decide = (id: number | string, call: Call = {}) =>
  post(decisionUrl(id), {
    who: "ta1",
    body: { decision: "rejected", reason: TA_REASON },
    ...call,
  });

function get(url: string, who: string | null) {
  return app.inject({
    method: "GET",
    url,
    headers: who === null ? {} : { authorization: `Bearer ${tokens[who]}` },
  });
}

async function published(subId: string, who = "student2") {
  return (await get(`/submissions/${subId}`, who)).json().published;
}

/** A published submission with one pending appeal on C1. */
async function pendingAppeal(options?: Parameters<typeof fixture>[0]) {
  const f = fixture(options);
  const res = await appeal(f.subId);
  expect(res.statusCode).toBe(201);
  return { ...f, id: res.json().id as number };
}

function expectProblem(
  res: Awaited<ReturnType<typeof post>>,
  slug: keyof typeof CONTRACT,
  instance: string,
) {
  const [status, title] = CONTRACT[slug];
  expect(res.statusCode).toBe(status);
  expect(res.headers["content-type"]).toMatch(/^application\/problem\+json/);
  const body = res.json();
  expect(body).toMatchObject({
    type: `https://leetkob.example/problems/${slug}`,
    title,
    status,
    instance,
  });
  return body;
}

const pointers = (body: { errors: { pointer: string }[] }) =>
  body.errors.map((e) => e.pointer).sort();

const countAppeals = () =>
  (db.prepare("SELECT COUNT(*) AS n FROM appeals").get() as { n: number }).n;

describe("POST /submissions/{submissionId}/appeals", () => {
  it("201: stores a pending appeal, shown on the deduction; the mark stays", async () => {
    const { labId, subId } = fixture();
    const res = await appeal(subId);
    expect(res.statusCode).toBe(201);
    expect(res.headers.location).toBe(`/submissions/${subId}`);
    const body = res.json();
    expect(body).toEqual({
      id: expect.any(Number),
      submissionId: subId,
      labId,
      studentId: "u-st-2",
      constraintCode: "C1",
      deduction: 3,
      reason: REASON,
      status: "pending",
      createdAt: T0.toISOString(),
      decision: null,
    });
    const p = await published(subId);
    expect(p.mark).toBe(3);
    expect(p.deductions[0]).toMatchObject({ removed: false, appeal: body });
    expect(p.deductions[1]).toMatchObject({ removed: false, appeal: null });
  });

  it("takes one appeal per deduction, so another deduction can still be appealed", async () => {
    const { subId } = await pendingAppeal();
    const res = await appeal(subId, {
      body: { constraintCode: "C2", reason: REASON },
    });
    expect(res.statusCode).toBe(201);
  });

  it("accepts a reason of exactly 2000 characters", async () => {
    const { subId } = fixture();
    const res = await appeal(subId, {
      body: { constraintCode: "C1", reason: "x".repeat(2000) },
    });
    expect(res.statusCode).toBe(201);
  });

  it("refuses an appeal before Publish (walkthrough, step 2)", async () => {
    const { subId } = fixture({ publishedAt: null });
    const before = countAppeals();
    expectProblem(await appeal(subId), "lab-not-published", appealUrl(subId));
    expect(countAppeals()).toBe(before);
  });

  it("refuses another student's submission exactly as an unknown one (step 6)", async () => {
    const { subId } = fixture();
    const before = countAppeals();
    const other = expectProblem(
      await appeal(subId, { who: "student1" }),
      "submission-not-found",
      appealUrl(subId),
    );
    const unknown = expectProblem(
      await appeal("sub-none"),
      "submission-not-found",
      appealUrl("sub-none"),
    );
    expect({ ...other, instance: "" }).toEqual({ ...unknown, instance: "" });
    expect(countAppeals()).toBe(before);
  });

  it("is open until just before publishedAt + 7 days, and closed from then on", async () => {
    const open = fixture({ publishedAt: "2026-12-15T08:00:00.001Z" });
    expect((await appeal(open.subId)).statusCode).toBe(201);
    const closed = fixture({ publishedAt: "2026-12-15T08:00:00.000Z" });
    const body = expectProblem(
      await appeal(closed.subId),
      "appeal-window-closed",
      appealUrl(closed.subId),
    );
    expect(body).toMatchObject({
      publishedAt: "2026-12-15T08:00:00.000Z",
      appealDeadline: "2026-12-22T08:00:00.000Z",
    });
  });

  it.each(["pending", "accepted", "rejected"])(
    "refuses a second appeal on a deduction whose appeal is %s (FAQ-14)",
    async (status) => {
      const { subId, id } = await pendingAppeal();
      if (status !== "pending") {
        await decide(id, { body: { decision: status, reason: TA_REASON } });
      }
      const body = expectProblem(
        await appeal(subId, {
          body: { constraintCode: "C1", reason: "Please look again." },
        }),
        "appeal-exists",
        appealUrl(subId),
      );
      expect(body.appeal).toMatchObject({ id, status, reason: REASON });
    },
  );

  it.each([
    ["no token", null, "unauthenticated"],
    ["an unknown token", "nope", "unauthenticated"],
    ["a TA", "ta1", "role-not-allowed"],
    ["an admin", "admin", "role-not-allowed"],
  ] as const)("refuses %s", async (_, who, slug) => {
    const { subId } = fixture();
    const body = expectProblem(
      await appeal(subId, { who }),
      slug,
      appealUrl(subId),
    );
    if (slug === "role-not-allowed") expect(body.requiredRole).toBe("student");
  });

  it.each([
    ["no body", null, [""]],
    ["an array", [], [""]],
    ["no fields", {}, ["/constraintCode", "/reason"]],
    [
      "an unknown field",
      { constraintCode: "C1", reason: REASON, mark: 10 },
      ["/mark"],
    ],
    ["a blank reason", { constraintCode: "C1", reason: " \n" }, ["/reason"]],
    [
      "a reason of 2001 characters",
      { constraintCode: "C1", reason: "x".repeat(2001) },
      ["/reason"],
    ],
    [
      "a constraint the TA passed",
      { constraintCode: "C3", reason: REASON },
      ["/constraintCode"],
    ],
    [
      "an unknown constraint",
      { constraintCode: "C9", reason: REASON },
      ["/constraintCode"],
    ],
  ])("422 on %s", async (_, body, expected) => {
    const { subId } = fixture();
    const problem = expectProblem(
      await appeal(subId, { body }),
      "validation-failed",
      appealUrl(subId),
    );
    expect(pointers(problem)).toEqual(expected);
  });

  it("422 on a submission that is not Accepted: it has no deduction (FAQ-04)", async () => {
    const { subId } = fixture({ judgeResult: "wrong_answer" });
    const problem = expectProblem(
      await appeal(subId),
      "validation-failed",
      appealUrl(subId),
    );
    expect(pointers(problem)).toEqual(["/constraintCode"]);
  });

  it("413, 415 and invalid JSON come before the token", async () => {
    const { subId } = fixture();
    const url = appealUrl(subId);
    const big = expectProblem(
      await appeal(subId, { who: null, rawBody: "x".repeat(16385) }),
      "payload-too-large",
      url,
    );
    expect(big.limitBytes).toBe(16384);
    expectProblem(
      await appeal(subId, { who: null, contentType: "text/plain" }),
      "unsupported-media-type",
      url,
    );
    expectProblem(
      await appeal(subId, { who: null, rawBody: "{" }),
      "validation-failed",
      url,
    );
  });

  it("checks Publish and the window before the body", async () => {
    const early = fixture({ publishedAt: null });
    expectProblem(
      await appeal(early.subId, { body: {} }),
      "lab-not-published",
      appealUrl(early.subId),
    );
    const late = fixture({ publishedAt: "2026-12-01T08:00:00.000Z" });
    expectProblem(
      await appeal(late.subId, { body: {} }),
      "appeal-window-closed",
      appealUrl(late.subId),
    );
  });
});

describe("GET /labs/{labId}/appeals", () => {
  const url = (labId: string, query = "") => `/labs/${labId}/appeals${query}`;

  it("lists the lab's appeals, oldest first, with the TA's evidence lines", async () => {
    const { labId, subId, id } = await pendingAppeal();
    clock = new Date("2026-12-22T07:00:00.000Z");
    const older = await appeal(subId, {
      body: { constraintCode: "C2", reason: REASON },
    });
    clock = T0;
    await pendingAppeal(); // another lab's appeal must not be listed
    await decide(id);

    const res = await get(url(labId), "ta1");
    expect(res.statusCode).toBe(200);
    expect(res.headers["cache-control"]).toBe("private, no-store");
    const body = res.json();
    expect(body.pendingCount).toBe(1);
    expect(body.appeals).toEqual([
      { ...older.json(), evidence: [TA_LINE] },
      {
        id,
        submissionId: subId,
        labId,
        studentId: "u-st-2",
        constraintCode: "C1",
        deduction: 3,
        reason: REASON,
        status: "rejected",
        createdAt: T0.toISOString(),
        decision: {
          reason: TA_REASON,
          decidedBy: "u-ta-1",
          decidedAt: T0.toISOString(),
        },
        evidence: [TA_LINE],
      },
    ]);

    const rejected = (await get(url(labId, "?status=rejected"), "ta1")).json();
    expect(rejected.appeals.map((a: { id: number }) => a.id)).toEqual([id]);
    expect(rejected.pendingCount).toBe(1);
    const accepted = (await get(url(labId, "?status=accepted"), "ta1")).json();
    expect(accepted).toEqual({ appeals: [], pendingCount: 1 });
  });

  it.each(["?status=open", "?status=pending&status=pending", "?page=2"])(
    "400 on %s",
    async (query) => {
      const { labId } = fixture();
      expectProblem(
        await get(url(labId, query), "ta1"),
        "invalid-query",
        url(labId),
      );
    },
  );

  it.each([
    [null, "unauthenticated"],
    ["student2", "role-not-allowed"],
    ["admin", "role-not-allowed"],
    ["ta2", "lab-not-found"],
  ] as const)(
    "refuses %s with %s, before the query is read",
    async (who, slug) => {
      const { labId } = fixture();
      expectProblem(await get(url(labId, "?page=2"), who), slug, url(labId));
    },
  );

  it("404 on an unknown lab", async () => {
    expectProblem(
      await get(url("lab-none"), "ta1"),
      "lab-not-found",
      url("lab-none"),
    );
  });
});

describe("POST /appeals/{appealId}/decision", () => {
  it("accepted: removes the deduction, raises the mark, keeps who, when and why", async () => {
    const { subId, id } = await pendingAppeal();
    const res = await decide(id, {
      body: { decision: "accepted", reason: "You are right." },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.mark).toBe(6);
    expect(body.appeal).toMatchObject({
      id,
      status: "accepted",
      reason: REASON,
      decision: {
        reason: "You are right.",
        decidedBy: "u-ta-1",
        decidedAt: T0.toISOString(),
      },
    });
    const p = await published(subId);
    expect(p.mark).toBe(6);
    expect(p.deductions).toHaveLength(2);
    expect(p.deductions[0]).toMatchObject({
      constraintCode: "C1",
      removed: true,
      appeal: body.appeal,
    });
    expect(await published(subId, "ta1")).toEqual(p);
  });

  it("rejected: the mark stays and the student reads the reason", async () => {
    const { subId, id } = await pendingAppeal();
    const res = await decide(id);
    expect(res.statusCode).toBe(200);
    expect(res.json().mark).toBe(3);
    const p = await published(subId);
    expect(p.mark).toBe(3);
    expect(p.deductions[0].removed).toBe(false);
    expect(p.deductions[0].appeal).toMatchObject({
      status: "rejected",
      decision: { reason: TA_REASON, decidedBy: "u-ta-1" },
    });
  });

  it("recounts the mark from the deductions left, not from the floor of 0", async () => {
    const { id } = await pendingAppeal({ deductions: [3, 9] });
    const res = await decide(id, {
      body: { decision: "accepted", reason: "You are right." },
    });
    expect(res.json().mark).toBe(1);
  });

  it("still decides after the 7 days", async () => {
    const { id } = await pendingAppeal();
    clock = new Date("2026-12-28T10:00:00.000Z");
    try {
      // A session lasts less than that, so the test moves its end.
      db.exec("UPDATE sessions SET expires_at = '2027-01-31T00:00:00.000Z'");
      expect((await decide(id)).statusCode).toBe(200);
    } finally {
      clock = T0;
    }
  });

  it("answers the same decision again with the stored appeal", async () => {
    const { id } = await pendingAppeal();
    const first = await decide(id);
    clock = new Date("2026-12-22T09:00:00.000Z");
    const again = await decide(id);
    clock = T0;
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual(first.json());
  });

  it.each([
    ["another decision", { decision: "accepted", reason: TA_REASON }],
    ["another reason", { decision: "rejected", reason: "Other words." }],
  ])("409 on %s once decided, and changes nothing", async (_, body) => {
    const { subId, id } = await pendingAppeal();
    const first = (await decide(id)).json();
    const problem = expectProblem(
      await decide(id, { body }),
      "appeal-already-decided",
      decisionUrl(id),
    );
    expect(problem.appeal).toEqual(first.appeal);
    expect((await published(subId)).mark).toBe(3);
  });

  it.each([
    [null, "unauthenticated"],
    ["student2", "role-not-allowed"],
    ["admin", "role-not-allowed"],
    ["ta2", "appeal-not-found"],
  ] as const)(
    "refuses %s with %s, before the body is checked",
    async (who, slug) => {
      const { id } = await pendingAppeal();
      const body = expectProblem(
        await decide(id, { who, body: {} }),
        slug,
        decisionUrl(id),
      );
      if (slug === "role-not-allowed") expect(body.requiredRole).toBe("ta");
    },
  );

  it.each(["999999", "0", "-1", "1.5", "abc"])("404 on the id %s", async (id) =>
    expectProblem(await decide(id), "appeal-not-found", decisionUrl(id)),
  );

  it.each([
    ["no body", null, [""]],
    ["no fields", {}, ["/decision", "/reason"]],
    ["no reason", { decision: "accepted" }, ["/reason"]],
    ["a blank reason", { decision: "rejected", reason: "  " }, ["/reason"]],
    [
      "a reason of 1001 characters",
      { decision: "rejected", reason: "x".repeat(1001) },
      ["/reason"],
    ],
    [
      "another decision word",
      { decision: "pending", reason: TA_REASON },
      ["/decision"],
    ],
    [
      "an unknown field",
      { decision: "rejected", reason: TA_REASON, mark: 10 },
      ["/mark"],
    ],
  ])("422 on %s", async (_, body, expected) => {
    const { id } = await pendingAppeal();
    const problem = expectProblem(
      await decide(id, { body }),
      "validation-failed",
      decisionUrl(id),
    );
    expect(pointers(problem)).toEqual(expected);
  });

  it("413 and 415 come before the token", async () => {
    const { id } = await pendingAppeal();
    const big = expectProblem(
      await decide(id, { who: null, rawBody: "x".repeat(16385) }),
      "payload-too-large",
      decisionUrl(id),
    );
    expect(big.limitBytes).toBe(16384);
    expectProblem(
      await decide(id, { who: null, contentType: "text/plain" }),
      "unsupported-media-type",
      decisionUrl(id),
    );
  });
});
