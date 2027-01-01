// Contract tests for the admin endpoints: docs/contract/list-users.md, create-user.md,
// set-user-password.md, list-classes.md, create-class.md, add-class-member.md and
// remove-class-member.md.
// Expected values are copied from the contracts on purpose: never import them from src/.
import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.ts";
import { openDatabase } from "../../src/db/connection.ts";
import { migrate } from "../../src/db/migrate.ts";
import { seedAccounts } from "../../src/db/seed.ts";
import { createStore } from "../../src/store.ts";

const PASSWORD = "pw-contract-test";
const NEW_PASSWORD = "pw-new-account";
const T0 = new Date("2027-01-01T03:00:00.000Z");
const TYPE = "https://leetkob.example/problems/";

const TITLES: Record<string, [number, string]> = {
  "unsupported-media-type": [415, "Unsupported media type"],
  unauthenticated: [401, "Authentication required"],
  "role-not-allowed": [403, "Your role may not do this"],
  "class-not-found": [404, "Class not found"],
  "user-not-found": [404, "User not found"],
  "validation-failed": [422, "Request body is invalid"],
  "email-taken": [409, "This email already has an account"],
  "class-name-taken": [409, "A class with this name already exists"],
  "admin-account-protected": [409, "Admin accounts cannot be changed here"],
  "last-ta": [409, "A class needs at least one TA"],
};

const NEW_STUDENT = {
  email: "an.nguyen@leetkob.example",
  displayName: "An Nguyen",
  role: "student",
  password: NEW_PASSWORD,
};

type Method = "GET" | "POST" | "PUT" | "DELETE";
type Response = Awaited<ReturnType<typeof send>>;

let db: DatabaseSync;
let app: ReturnType<typeof buildApp>;
let admin: string;

beforeEach(async () => {
  db = openDatabase(":memory:");
  migrate(db);
  seedAccounts(db, PASSWORD);
  app = buildApp(createStore({ users: [], labs: [], now: () => T0 }), db);
  admin = await signIn("admin@leetkob.example");
});

// null sends no Authorization header; a null body sends no body.
function send(
  method: Method,
  url: string,
  token: string | null,
  body: unknown = null,
) {
  return app.inject({
    method,
    url,
    headers: {
      ...(token === null ? {} : { authorization: `Bearer ${token}` }),
      ...(body === null ? {} : { "content-type": "application/json" }),
    },
    ...(body === null ? {} : { payload: JSON.stringify(body) }),
  });
}

const login = (email: string, password: string) =>
  send("POST", "/auth/login", null, { email, password });

async function signIn(email: string, password = PASSWORD): Promise<string> {
  const res = await login(email, password);
  expect(res.statusCode).toBe(200);
  return res.json().token;
}

function expectOk(res: Response, status = 200) {
  expect(res.statusCode, res.body).toBe(status);
  expect(res.headers["content-type"]).toMatch(/^application\/json/);
  expect(res.headers["cache-control"]).toBe("private, no-store");
  expect(res.body).not.toMatch(/password|scrypt|hash/i);
  return res.json();
}

function expectProblem(res: Response, slug: string, instance: string) {
  const [status, title] = TITLES[slug]!;
  expect(res.statusCode, res.body).toBe(status);
  expect(res.headers["content-type"]).toMatch(/^application\/problem\+json/);
  expect(res.json()).toMatchObject({
    type: TYPE + slug,
    title,
    status,
    instance,
  });
  return res.json();
}

const pointers = (res: Response) =>
  (res.json().errors as { pointer: string }[]).map((e) => e.pointer);

const ENDPOINTS: [Method, string, unknown][] = [
  ["GET", "/users", null],
  ["POST", "/users", NEW_STUDENT],
  ["PUT", "/users/u-st-1/password", { password: NEW_PASSWORD }],
  ["GET", "/classes", null],
  ["POST", "/classes", { name: "CQ2023/3", taId: "u-ta-1" }],
  ["PUT", "/classes/class-b/members/u-st-1", null],
  ["DELETE", "/classes/class-a/members/u-st-1", null],
];

const snapshot = () =>
  JSON.stringify(
    ["users", "classes", "class_members"].map((table) =>
      db.prepare(`SELECT * FROM ${table} ORDER BY 1, 2`).all(),
    ),
  );

describe("every admin endpoint", () => {
  it.each(ENDPOINTS)(
    "%s %s: 401 without a valid token, and nothing changes",
    async (method, url, body) => {
      const before = snapshot();
      for (const token of [null, "nope"]) {
        expectProblem(
          await send(method, url, token, body),
          "unauthenticated",
          url,
        );
      }
      expect(snapshot()).toBe(before);
    },
  );

  it.each(ENDPOINTS)(
    "%s %s: 403 for a TA and a student, and nothing changes",
    async (method, url, body) => {
      const before = snapshot();
      for (const email of ["ta1@leetkob.example", "student1@leetkob.example"]) {
        const problem = expectProblem(
          await send(method, url, await signIn(email), body),
          "role-not-allowed",
          url,
        );
        expect(problem.requiredRole).toBe("admin");
      }
      expect(snapshot()).toBe(before);
    },
  );

  it("checks the role before the path and the body", async () => {
    const ta = await signIn("ta1@leetkob.example");
    for (const [method, url, body] of [
      ["POST", "/users", {}],
      ["PUT", "/users/u-nobody/password", {}],
      ["POST", "/classes", {}],
      ["PUT", "/classes/class-z/members/u-nobody", null],
      ["DELETE", "/classes/class-z/members/u-nobody", null],
    ] as [Method, string, unknown][]) {
      expectProblem(await send(method, url, ta, body), "role-not-allowed", url);
    }
  });

  it.each([
    ["POST", "/users"],
    ["PUT", "/users/u-st-1/password"],
    ["POST", "/classes"],
  ] as [Method, string][])(
    "%s %s: reads the body before the token",
    async (method, url) => {
      const raw = (type: string, payload: string) =>
        app.inject({ method, url, headers: { "content-type": type }, payload });
      expectProblem(
        await raw("text/plain", "x"),
        "unsupported-media-type",
        url,
      );
      expectProblem(
        await raw("application/json", "{"),
        "validation-failed",
        url,
      );
      // With a token, no body and a body that is not an object break the body rules.
      expectProblem(await send(method, url, admin), "validation-failed", url);
      const list = await send(method, url, admin, []);
      expectProblem(list, "validation-failed", url);
      expect(pointers(list)).toEqual([""]);
    },
  );
});

describe("GET /users", () => {
  it("lists every account by email, with its classes", async () => {
    const { users } = expectOk(await send("GET", "/users", admin));
    expect(users.map((u: { email: string }) => u.email)).toEqual([
      "admin@leetkob.example",
      "student1@leetkob.example",
      "student2@leetkob.example",
      "ta1@leetkob.example",
      "ta2@leetkob.example",
    ]);
    expect(users[0]).toMatchObject({ role: "admin", classes: [] });
    expect(users[1]).toEqual({
      id: "u-st-1",
      email: "student1@leetkob.example",
      displayName: "Student One",
      role: "student",
      createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
      classes: [{ id: "class-a", name: "Class A" }],
    });
  });
});

describe("POST /users", () => {
  it.each(["ta", "student"])(
    "creates a %s in no class, who can sign in",
    async (role) => {
      const res = await send("POST", "/users", admin, {
        ...NEW_STUDENT,
        email: "  An.Nguyen@leetkob.example ",
        displayName: " An Nguyen ",
        role,
      });
      const user = expectOk(res, 201);
      expect(user).toEqual({
        id: expect.any(String),
        email: "An.Nguyen@leetkob.example",
        displayName: "An Nguyen",
        role,
        createdAt: T0.toISOString(),
        classes: [],
      });
      expect(res.headers.location).toBe(`/users/${user.id}`);

      const signedIn = await login("an.nguyen@leetkob.example", NEW_PASSWORD);
      expect(signedIn.json().user).toMatchObject({ id: user.id, role });
    },
  );

  it("stores the scrypt hash, never the password", async () => {
    const { id } = expectOk(
      await send("POST", "/users", admin, NEW_STUDENT),
      201,
    );
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    expect(row?.password_hash).toMatch(/^scrypt\$/);
    expect(JSON.stringify(row)).not.toContain(NEW_PASSWORD);
  });

  it("refuses to create an admin", async () => {
    const before = snapshot();
    const res = await send("POST", "/users", admin, {
      ...NEW_STUDENT,
      role: "admin",
    });
    expectProblem(res, "validation-failed", "/users");
    expect(pointers(res)).toEqual(["/role"]);
    expect(snapshot()).toBe(before);
  });

  it("409 for an email that is taken, in any letter case", async () => {
    const before = snapshot();
    for (const email of [
      "student1@leetkob.example",
      "STUDENT1@leetkob.example",
    ]) {
      expectProblem(
        await send("POST", "/users", admin, { ...NEW_STUDENT, email }),
        "email-taken",
        "/users",
      );
    }
    expect(snapshot()).toBe(before);
  });

  it.each([
    ["email", 5],
    ["email", "ab"],
    ["email", "no-at.example"],
    ["email", "a@"],
    ["email", "@b.example"],
    ["email", "a@b@c.example"],
    ["email", "a b@c.example"],
    ["email", `${"a".repeat(250)}@b.cd`],
    ["displayName", ""],
    ["displayName", "   "],
    ["displayName", "x".repeat(101)],
    ["role", "teacher"],
    ["password", "1234567"],
    ["password", "x".repeat(129)],
    ["password", 12345678],
  ])("422 when %s is %j", async (field, value) => {
    const res = await send("POST", "/users", admin, {
      ...NEW_STUDENT,
      [field]: value,
    });
    expectProblem(res, "validation-failed", "/users");
    expect(pointers(res)).toEqual([`/${field}`]);
  });

  it("accepts the limits of each field", async () => {
    expectOk(
      await send("POST", "/users", admin, {
        email: `${"a".repeat(249)}@b.cd`,
        displayName: "x".repeat(100),
        role: "ta",
        password: "x".repeat(128),
      }),
      201,
    );
    expectOk(
      await send("POST", "/users", admin, {
        email: "a@b",
        displayName: "x",
        role: "ta",
        password: "x".repeat(8),
      }),
      201,
    );
  });

  it("names every wrong field at once, unknown ones included", async () => {
    const res = await send("POST", "/users", admin, { isAdmin: true });
    expectProblem(res, "validation-failed", "/users");
    expect(pointers(res).sort()).toEqual([
      "/displayName",
      "/email",
      "/isAdmin",
      "/password",
      "/role",
    ]);
  });
});

describe("PUT /users/{userId}/password", () => {
  const url = "/users/u-st-1/password";

  it("replaces the password and ends the sessions of that account only", async () => {
    const student = await signIn("student1@leetkob.example");
    const other = await signIn("student2@leetkob.example");

    const user = expectOk(
      await send("PUT", url, admin, { password: NEW_PASSWORD }),
    );
    expect(user).toMatchObject({
      id: "u-st-1",
      classes: [{ id: "class-a", name: "Class A" }],
    });

    expectProblem(await send("GET", "/me", student), "unauthenticated", "/me");
    expect((await send("GET", "/me", other)).statusCode).toBe(200);
    expect((await send("GET", "/me", admin)).statusCode).toBe(200);

    const old = await login("student1@leetkob.example", PASSWORD);
    expect(old.statusCode).toBe(401);
    await signIn("student1@leetkob.example", NEW_PASSWORD);
  });

  it("404 for an unknown account, before the body rules", async () => {
    const unknown = "/users/u-nobody/password";
    expectProblem(
      await send("PUT", unknown, admin, {}),
      "user-not-found",
      unknown,
    );
  });

  it("422 for a password outside 8 to 128 characters or another field", async () => {
    for (const [body, pointer] of [
      [{}, "/password"],
      [{ password: "1234567" }, "/password"],
      [{ password: "x".repeat(129) }, "/password"],
      [{ password: NEW_PASSWORD, role: "admin" }, "/role"],
    ] as const) {
      const res = await send("PUT", url, admin, body);
      expectProblem(res, "validation-failed", url);
      expect(pointers(res)).toEqual([pointer]);
    }
    await signIn("student1@leetkob.example");
  });

  it("409 for an admin account, which keeps its password and session", async () => {
    const own = "/users/u-admin/password";
    expectProblem(
      await send("PUT", own, admin, { password: NEW_PASSWORD }),
      "admin-account-protected",
      own,
    );
    expectProblem(await send("PUT", own, admin, {}), "validation-failed", own);
    expect((await send("GET", "/me", admin)).statusCode).toBe(200);
    await signIn("admin@leetkob.example");
  });
});

describe("GET /classes and POST /classes", () => {
  it("creates a class with its first TA and lists every class by name", async () => {
    const res = await send("POST", "/classes", admin, {
      name: " Algorithms ",
      taId: "u-ta-1",
    });
    const created = expectOk(res, 201);
    expect(created).toEqual({
      id: expect.any(String),
      name: "Algorithms",
      createdAt: T0.toISOString(),
    });
    expect(res.headers.location).toBe(`/classes/${created.id}`);

    const ta = await signIn("ta1@leetkob.example");
    const labs = await send("GET", `/classes/${created.id}/labs`, ta);
    expect(labs.statusCode).toBe(200);

    const { classes } = expectOk(await send("GET", "/classes", admin));
    expect(classes).toEqual([
      created,
      {
        id: "class-a",
        name: "Class A",
        createdAt: expect.stringMatching(/Z$/),
      },
      {
        id: "class-b",
        name: "Class B",
        createdAt: expect.stringMatching(/Z$/),
      },
    ]);
  });

  it("409 for a name that is taken", async () => {
    const before = snapshot();
    expectProblem(
      await send("POST", "/classes", admin, {
        name: " Class A ",
        taId: "u-ta-2",
      }),
      "class-name-taken",
      "/classes",
    );
    expect(snapshot()).toBe(before);
  });

  it("422 for a wrong name, a TA who is none, or another field", async () => {
    const before = snapshot();
    const taId = "u-ta-1";
    for (const [body, ...wrong] of [
      [{}, "/name", "/taId"],
      [{ name: "  ", taId }, "/name"],
      [{ name: 7, taId }, "/name"],
      [{ name: "x".repeat(101), taId }, "/name"],
      [{ name: "Ok", taId, id: "class-a" }, "/id"],
      [{ name: "Ok" }, "/taId"],
      [{ name: "Ok", taId: 7 }, "/taId"],
      [{ name: "Ok", taId: "u-nobody" }, "/taId"],
      [{ name: "Ok", taId: "u-st-1" }, "/taId"],
      [{ name: "Ok", taId: "u-admin" }, "/taId"],
      [{ name: "", taId: "u-st-1" }, "/name", "/taId"],
    ] as const) {
      const res = await send("POST", "/classes", admin, body);
      expectProblem(res, "validation-failed", "/classes");
      expect(pointers(res)).toEqual(wrong);
    }
    expect(snapshot()).toBe(before);
  });
});

describe("PUT and DELETE /classes/{classId}/members/{userId}", () => {
  const A = { id: "class-a", name: "Class A" };
  const B = { id: "class-b", name: "Class B" };
  const labsOfB = async (token: string) =>
    (await send("GET", "/classes/class-b/labs", token)).statusCode;

  it("opens and closes the class to the account, without a new login", async () => {
    const url = "/classes/class-b/members/u-st-1";
    const student = await signIn("student1@leetkob.example");
    expect(await labsOfB(student)).toBe(404);

    for (let i = 0; i < 2; i++) {
      const user = expectOk(await send("PUT", url, admin));
      expect(user).toMatchObject({ id: "u-st-1", classes: [A, B] });
    }
    expect(await labsOfB(student)).toBe(200);

    for (let i = 0; i < 2; i++) {
      const user = expectOk(await send("DELETE", url, admin));
      expect(user).toMatchObject({ id: "u-st-1", classes: [A] });
    }
    expect(await labsOfB(student)).toBe(404);
  });

  it("keeps the submissions of a student who leaves, and they can still read them", async () => {
    const ta = await signIn("ta1@leetkob.example");
    const student = await signIn("student1@leetkob.example");
    const lab = await send("POST", "/classes/class-a/labs", ta, {
      title: "Sum",
      statementMd: "Add two numbers.",
      tests: [{ input: "1 2", expectedOutput: "3" }],
      constraints: [],
    });
    const sent = await send(
      "POST",
      `/labs/${lab.json().id}/submissions`,
      student,
      { sourceCode: "int main() {}" },
    );
    expect(sent.statusCode).toBe(202);

    expectOk(await send("DELETE", "/classes/class-a/members/u-st-1", admin));
    const read = await send(
      "GET",
      `/submissions/${sent.json().submissionId}`,
      student,
    );
    expect(read.statusCode).toBe(200);
    const again = await send(
      "POST",
      `/labs/${lab.json().id}/submissions`,
      student,
      { sourceCode: "int main() {}" },
    );
    expect(again.statusCode).toBe(404);
  });

  it("never leaves a class without a TA", async () => {
    const only = "/classes/class-a/members/u-ta-1";
    const before = snapshot();
    expectProblem(await send("DELETE", only, admin), "last-ta", only);
    expect(snapshot()).toBe(before);

    // A TA who is not in the class is not its only TA: the answer stays a success.
    expectOk(await send("DELETE", "/classes/class-a/members/u-ta-2", admin));

    expectOk(await send("PUT", "/classes/class-a/members/u-ta-2", admin));
    expectOk(await send("DELETE", only, admin));
    const last = "/classes/class-a/members/u-ta-2";
    expectProblem(await send("DELETE", last, admin), "last-ta", last);
  });

  it.each(["PUT", "DELETE"] as const)(
    "%s: 404 for the class, then the account, and 409 for an admin",
    async (method) => {
      const before = snapshot();
      for (const [url, slug] of [
        ["/classes/class-z/members/u-nobody", "class-not-found"],
        ["/classes/class-a/members/u-nobody", "user-not-found"],
        ["/classes/class-a/members/u-admin", "admin-account-protected"],
      ] as const) {
        expectProblem(await send(method, url, admin), slug, url);
      }
      expect(snapshot()).toBe(before);
    },
  );
});

it("an admin still cannot read labs, and a new TA can create one", async () => {
  const { id: userId } = expectOk(
    await send("POST", "/users", admin, { ...NEW_STUDENT, role: "ta" }),
    201,
  );
  const { id: classId } = expectOk(
    await send("POST", "/classes", admin, { name: "CQ2023/3", taId: userId }),
    201,
  );

  const url = `/classes/${classId}/labs`;
  const ta = await signIn(NEW_STUDENT.email, NEW_PASSWORD);
  const lab = await send("POST", url, ta, {
    title: "Sum",
    statementMd: "Add two numbers.",
    tests: [{ input: "1 2", expectedOutput: "3" }],
    constraints: [],
  });
  expect(lab.statusCode).toBe(201);
  expect((await send("GET", url, admin)).statusCode).toBe(403);
});
