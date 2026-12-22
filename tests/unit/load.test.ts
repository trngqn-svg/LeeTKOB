import { spawn } from "node:child_process";
import { startWorker } from "../../src/worker.ts";
import { createPipeline } from "../../src/judge/pipeline.ts";
import { createGeminiModelClient } from "../../src/judge/model.ts";
import { it, expect } from "vitest";
import { runLoad, summarize, type Row } from "../../load/run.ts";
import { seedAccounts, seedLoadStudents } from "../../src/db/seed.ts";
import { migrate } from "../../src/db/migrate.ts";
import { openDatabase } from "../../src/db/connection.ts";
import { buildApp } from "../../src/app.ts";
import { createStore } from "../../src/store.ts";

it("Q20 counts distinct students, terminal failures, missing rows, duplicates and nearest ranks", () => {
  const rows: Row[] = Array.from({ length: 20 }, (_, i) => ({
    id: "s" + i,
    studentId: "u" + i,
    status: "judged",
    judgeResult: "accepted",
    createdAt: new Date(0).toISOString(),
    finishedAt: new Date(1000 * (i + 1)).toISOString(),
    modelCalls: 2,
    modelCostUsd: 0.01,
    cappedChecks: 0,
  }));
  const result = summarize(
    [
      ...rows,
      {
        ...rows[0]!,
        id: "dup",
        status: "failed",
        judgeResult: null,
        modelCalls: 0,
        modelCostUsd: 0,
        cappedChecks: 0,
      },
    ],
    Array.from({ length: 21 }, (_, i) => "u" + i),
  );
  expect(result).toMatchObject({
    judged: 20,
    missing: 1,
    duplicates: 1,
    failed: 1,
    p50Ms: 10000,
    p95Ms: 19000,
    modelSubmissions: 20,
    modelCalls: 40,
    costUsd: 0.2,
  });
  expect(
    summarize([{ ...rows[0]!, status: "running", finishedAt: null }], ["u0"])
      .drainMs,
  ).toBeNull();
});

it("Q20 runs 80 distinct authenticated submitters on a fresh lab and only retries 429", async () => {
  const db = openDatabase(":memory:");
  migrate(db);
  const password = "load-fixture";
  seedAccounts(db, password);
  seedLoadStudents(db, password);
  const app = buildApp(createStore({ users: [], labs: [] }), db);
  let posts = 0;
  let lab = "";
  const waits: number[] = [];
  try {
    const request: typeof fetch = async (url, init) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith("/submissions") && init?.method === "POST") {
        posts++;
        if (posts === 1)
          return new Response("{}", {
            status: 429,
            headers: { "Retry-After": "2" },
          });
        if (posts === 2) return new Response("{}", { status: 503 });
      }
      if (path.endsWith("/submissions") && init?.method !== "POST") {
        // Simulate the worker finishing. No submitted code runs in this test.
        db.exec(
          "UPDATE submissions SET status='judged', judge_result='accepted',finished_at=created_at",
        );
      }
      const response = await app.inject({
        method: init?.method === "POST" ? "POST" : "GET",
        url: path,
        headers: init?.headers as Record<string, string>,
        payload: init?.body as string,
      });
      if (response.statusCode === 201) lab = response.json().id;
      return new Response(response.body, { status: response.statusCode });
    };
    const report = await runLoad({
      baseUrl: "http://localhost",
      password,
      request,
      pause: async (ms) => {
        waits.push(ms);
      },
    });
    expect(waits).toContain(2000);
    expect(posts).toBe(81);
    expect(report).toMatchObject({
      ok: false,
      accepted: 79,
      judged: 79,
      missing: 1,
      duplicates: 0,
      retries429: 1,
      http5xx: 1,
      labId: lab,
    });
    expect(
      db
        .prepare(
          "SELECT COUNT(DISTINCT student_id) n FROM submissions WHERE lab_id=?",
        )
        .get(lab)?.n,
    ).toBe(79);
    expect(
      db
        .prepare("SELECT kind FROM lab_constraints WHERE lab_id=? ORDER BY id")
        .all(lab),
    ).toEqual([{ kind: "ban_list" }, { kind: "semantic" }]);
    expect(JSON.stringify(report)).not.toContain(password);
  } finally {
    await app.close();
    db.close();
  }
}, 60000);

it("Q20 CLI delivers 80/80 over loopback HTTP and reads persisted model usage", async () => {
  const db = openDatabase(":memory:");
  const password = "local-only-fixture";
  migrate(db);
  seedAccounts(db, password);
  seedLoadStudents(db, password);
  const app = buildApp(createStore({ users: [], labs: [] }), db);
  const base = await app.listen({ host: "127.0.0.1", port: 0 });
  const judgeConstraints = createPipeline({
    modelOff: false,
    timeoutMs: 3000,
    modelClient: createGeminiModelClient({
      apiKey: "fixture",
      model: "gemini-helium",
      fetchFn: async () =>
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  { text: JSON.stringify({ verdict: "pass", evidence: [] }) },
                ],
              },
            },
          ],
          usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 10 },
        }),
    }),
  });
  const worker = startWorker(
    {
      db,
      queue: { workerId: "fixture", leaseSeconds: 60, maxAttempts: 3 },
      now: () => new Date(),
      runInSandbox: async () => ({ result: "accepted", tests: [] }),
      judgeConstraints,
      samplePass: () => false,
    },
    { pollMs: 20 },
  );
  try {
    const child = spawn(
      process.execPath,
      ["--experimental-strip-types", "load/run.ts", base],
      { windowsHide: true, timeout: 45000 },
    );
    let out = "";
    let err = "";
    child.stdout.on("data", (b) => (out += b));
    child.stderr.on("data", (b) => (err += b));
    child.stdin.end(password);
    const exit = await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", resolve);
    });
    expect(exit, err + out).toBe(0);
    const report = JSON.parse(out);
    expect(report).toMatchObject({
      ok: true,
      students: 80,
      accepted: 80,
      judged: 80,
      duplicates: 0,
      missing: 0,
      modelSubmissions: 80,
      modelCalls: 80,
      costUsd: 0.012,
      cappedChecks: 0,
      http5xx: 0,
    });
    expect(report.sentWithinMs).toBeLessThanOrEqual(10000);
    expect(report.arrivalSpanMs).toBeLessThanOrEqual(10000);
    expect(report.drainMs).toBeGreaterThanOrEqual(report.p95Ms);
    if (process.env.SHOW_LOAD_FIXTURE === "1") console.log(out);
  } finally {
    await worker.stop();
    await app.close();
    db.close();
  }
}, 90000);
