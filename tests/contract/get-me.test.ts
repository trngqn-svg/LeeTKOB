// Contract tests for docs/contract/get-me.md and docs/contract/get-my-classes.md.
// Expected values are copied from the contracts on purpose: never import them from src/.
import type { DatabaseSync } from "node:sqlite";
import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.ts";
import { openDatabase } from "../../src/db/connection.ts";
import { migrate } from "../../src/db/migrate.ts";
import { seedAccounts } from "../../src/db/seed.ts";
import { createStore } from "../../src/store.ts";

const PASSWORD = "pw-contract-test";
const T0 = new Date("2026-12-15T09:00:00.000Z");

let db: DatabaseSync;
let app: ReturnType<typeof buildApp>;
const tokens: Record<string, string> = {};

beforeAll(async () => {
  db = openDatabase(":memory:");
  migrate(db);
  seedAccounts(db, PASSWORD);
  app = buildApp(createStore({ users: [], labs: [], now: () => T0 }), db);
  for (const [who, email] of [
    ["ta1", "ta1@leetkob.example"],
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
});

// null sends no Authorization header.
function get(url: string, token: string | null) {
  return app.inject({
    method: "GET",
    url,
    headers: token === null ? {} : { authorization: `Bearer ${token}` },
  });
}

function expect200(res: Awaited<ReturnType<typeof get>>) {
  expect(res.statusCode).toBe(200);
  expect(res.headers["content-type"]).toMatch(/^application\/json/);
  expect(res.headers["cache-control"]).toBe("private, no-store");
  return res.json();
}

describe("GET /me", () => {
  it("answers the caller's account for every role", async () => {
    expect(expect200(await get("/me", tokens.student ?? ""))).toEqual({
      id: "u-st-1",
      email: "student1@leetkob.example",
      displayName: "Student One",
      role: "student",
    });
    expect(expect200(await get("/me", tokens.ta1 ?? ""))).toMatchObject({
      id: "u-ta-1",
      role: "ta",
    });
    expect(expect200(await get("/me", tokens.admin ?? ""))).toMatchObject({
      id: "u-admin",
      role: "admin",
    });
  });

  it("never contains the password hash or the token", async () => {
    const res = await get("/me", tokens.student ?? "");
    expect(res.body).not.toMatch(/password|hash|token|expires/i);
  });

  it("401 for no token and an unknown token", async () => {
    for (const res of [await get("/me", null), await get("/me", "nope")]) {
      expect(res.statusCode).toBe(401);
      expect(res.headers["content-type"]).toMatch(
        /^application\/problem\+json/,
      );
      expect(res.json()).toMatchObject({
        type: "https://leetkob.example/problems/unauthenticated",
        title: "Authentication required",
        status: 401,
        instance: "/me",
      });
    }
  });
});

describe("GET /me/classes", () => {
  it("lists the classes the caller belongs to, ordered by name", async () => {
    db.prepare("INSERT INTO classes (id, name) VALUES (?, ?)").run(
      "class-0",
      "AAA first by name",
    );
    db.prepare(
      "INSERT INTO class_members (class_id, user_id) VALUES (?, ?)",
    ).run("class-0", "u-st-1");
    expect(expect200(await get("/me/classes", tokens.student ?? ""))).toEqual({
      classes: [
        { id: "class-0", name: "AAA first by name" },
        { id: "class-a", name: "Class A" },
      ],
    });
    expect(expect200(await get("/me/classes", tokens.ta1 ?? ""))).toEqual({
      classes: [{ id: "class-a", name: "Class A" }],
    });
  });

  it("answers an empty list for an admin, who belongs to no class", async () => {
    expect(expect200(await get("/me/classes", tokens.admin ?? ""))).toEqual({
      classes: [],
    });
  });

  it("401 for no token", async () => {
    const res = await get("/me/classes", null);
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({
      type: "https://leetkob.example/problems/unauthenticated",
      instance: "/me/classes",
    });
  });
});
