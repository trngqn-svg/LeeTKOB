// Contract tests for docs/contract/list-class-labs.md.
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
  "class-not-found": [404, "Class not found"],
} as const;

const PASSWORD = "pw-contract-test";
let clock = new Date("2026-12-14T09:00:00.000Z");

let db: DatabaseSync;
let app: ReturnType<typeof buildApp>;
const tokens: Record<string, string> = {};
let older = "";
let newer = "";

function labBody(title: string, deadline: string | null) {
  return {
    title,
    statementMd: "# Task\n\nRead n.",
    deadline,
    tests: [{ input: "1\n", expectedOutput: "1\n" }],
    constraints: [{ text: "Do not call `std::sort`.", deduction: 3 }],
  };
}

async function createLab(token: string, classId: string, body: object) {
  const res = await app.inject({
    method: "POST",
    url: `/classes/${classId}/labs`,
    headers: { authorization: `Bearer ${token}` },
    payload: body,
  });
  expect(res.statusCode).toBe(201);
  return res.json().id as string;
}

beforeAll(async () => {
  db = openDatabase(":memory:");
  migrate(db);
  seedAccounts(db, PASSWORD);
  app = buildApp(createStore({ users: [], labs: [], now: () => clock }), db);
  for (const [who, email] of [
    ["ta1", "ta1@leetkob.example"],
    ["ta2", "ta2@leetkob.example"],
    ["student", "student1@leetkob.example"],
    ["admin", "admin@leetkob.example"],
  ] as const) {
    const res = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email, password: PASSWORD },
    });
    tokens[who] = res.json().token;
  }
  older = await createLab(
    tokens.ta1 ?? "",
    "class-a",
    labBody("Merge sort", "2026-12-20T17:00:00.000Z"),
  );
  clock = new Date("2026-12-15T09:00:00.000Z");
  newer = await createLab(
    tokens.ta1 ?? "",
    "class-a",
    labBody("Binary search", null),
  );
  await createLab(tokens.ta2 ?? "", "class-b", labBody("Other class", null));
  // Publish the older lab as POST /labs/{labId}/publish would leave it.
  db.prepare(
    "INSERT INTO publications (lab_id, published_at, published_by, marks_published) VALUES (?, ?, ?, ?)",
  ).run(older, "2026-12-21T09:00:00.000Z", "u-ta-1", 0);
  db.prepare("UPDATE labs SET status = 'published' WHERE id = ?").run(older);
});

// null sends no Authorization header.
function list(classId: string, token: string | null) {
  return app.inject({
    method: "GET",
    url: `/classes/${classId}/labs`,
    headers: token === null ? {} : { authorization: `Bearer ${token}` },
  });
}

type Res = Awaited<ReturnType<typeof list>>;

function expectProblem(res: Res, slug: keyof typeof CONTRACT, classId: string) {
  const [status, title] = CONTRACT[slug];
  expect(res.statusCode).toBe(status);
  expect(res.headers["content-type"]).toMatch(/^application\/problem\+json/);
  const body = res.json();
  expect(body).toMatchObject({
    type: `https://leetkob.example/problems/${slug}`,
    title,
    status,
    instance: `/classes/${classId}/labs`,
  });
  expect(typeof body.detail).toBe("string");
  return body;
}

describe("200", () => {
  it("lists every lab of the class, newest first, with the fields the contract names", async () => {
    const res = await list("class-a", tokens.student ?? "");
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^application\/json/);
    expect(res.headers["cache-control"]).toBe("private, no-store");
    expect(res.json()).toEqual({
      labs: [
        {
          id: newer,
          title: "Binary search",
          status: "open",
          deadline: null,
          publishedAt: null,
          createdAt: "2026-12-15T09:00:00.000Z",
        },
        {
          id: older,
          title: "Merge sort",
          status: "published",
          deadline: "2026-12-20T17:00:00.000Z",
          publishedAt: "2026-12-21T09:00:00.000Z",
          createdAt: "2026-12-14T09:00:00.000Z",
        },
      ],
    });
  });

  it("gives a TA the same answer as a student", async () => {
    const asStudent = (await list("class-a", tokens.student ?? "")).json();
    const asTa = (await list("class-a", tokens.ta1 ?? "")).json();
    expect(asTa).toEqual(asStudent);
  });

  it("carries no statement, test or constraint", async () => {
    const text = (await list("class-a", tokens.student ?? "")).body;
    for (const word of ["statementMd", "tests", "constraints", "input"]) {
      expect(text).not.toContain(`"${word}`);
    }
  });

  it("answers an empty list for a class with no lab", async () => {
    db.prepare("INSERT INTO classes (id, name) VALUES (?, ?)").run(
      "class-empty",
      "Empty",
    );
    db.prepare(
      "INSERT INTO class_members (class_id, user_id) VALUES (?, ?)",
    ).run("class-empty", "u-st-1");
    const res = await list("class-empty", tokens.student ?? "");
    expect(res.json()).toEqual({ labs: [] });
  });
});

describe("errors", () => {
  it("401 for no token and an unknown token", async () => {
    expectProblem(await list("class-a", null), "unauthenticated", "class-a");
    expectProblem(await list("class-a", "nope"), "unauthenticated", "class-a");
  });

  it("403 for an admin, naming the roles that may list labs", async () => {
    const body = expectProblem(
      await list("class-a", tokens.admin ?? ""),
      "role-not-allowed",
      "class-a",
    );
    expect(body.requiredRole).toEqual(["ta", "student"]);
  });

  it("404 alike for a class the caller is not in and a class that does not exist", async () => {
    const notMine = expectProblem(
      await list("class-b", tokens.student ?? ""),
      "class-not-found",
      "class-b",
    );
    const otherTa = expectProblem(
      await list("class-a", tokens.ta2 ?? ""),
      "class-not-found",
      "class-a",
    );
    const missing = expectProblem(
      await list("class-zzz", tokens.student ?? ""),
      "class-not-found",
      "class-zzz",
    );
    expect(notMine.detail).toBe(missing.detail);
    expect(otherTa.detail).toBe(missing.detail);
  });

  it("checks authentication, then the role, then the class", async () => {
    expectProblem(
      await list("class-zzz", null),
      "unauthenticated",
      "class-zzz",
    );
    expectProblem(
      await list("class-zzz", tokens.admin ?? ""),
      "role-not-allowed",
      "class-zzz",
    );
  });
});
