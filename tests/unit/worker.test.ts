// The judge worker: one claimed job through the sandbox and the pipeline into the guarded
// finish (docs/ARCHITECTURE.md, sections 4.2 and 5). The sandbox and the pipeline are fakes:
// the real ones are tasks Q6 and L7, and no test runs student code or calls a model.
import { createServer } from "node:http";
import { readJudgeWindow } from "../../src/slo.ts";
import { createTelemetry } from "../../src/telemetry.ts";
import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPipeline } from "../../src/judge/pipeline.ts";
import { createGeminiModelClient } from "../../src/judge/model.ts";
import { buildApp } from "../../src/app.ts";
import { openDatabase } from "../../src/db/connection.ts";
import { migrate } from "../../src/db/migrate.ts";
import { seedAccounts } from "../../src/db/seed.ts";
import type {
  ConstraintResult,
  RunInSandbox,
  SandboxOutcome,
} from "../../src/judge/types.ts";
import { createStore } from "../../src/store.ts";
import {
  startWorker,
  workOnce,
  type JudgeConstraints,
  type WorkerDeps,
} from "../../src/worker.ts";

const PASSWORD = "pw-worker-test";
const T0 = new Date("2026-11-26T09:00:00.000Z");
const SOURCE = "#include <algorithm>\nint main() { return 0; }\n";
const QUEUE = { workerId: "w1", leaseSeconds: 60, maxAttempts: 3 };

const LAB_BODY = {
  title: "Merge sort",
  statementMd: "# Sort\n\nRead n, then n integers.",
  deadline: "2026-12-01T15:00:00Z",
  timeLimitMs: 2000,
  memoryLimitMb: 128,
  tests: [
    { input: "2\n2 1\n", expectedOutput: "1 2\n" },
    { input: "1\n7\n", expectedOutput: "7\n" },
  ],
  constraints: [
    { text: "Do not call `std::sort`.", deduction: 3 },
    { text: "Write a merge sort yourself.", deduction: 4 },
  ],
};

const ACCEPTED: SandboxOutcome = {
  result: "accepted",
  tests: [
    { position: 1, result: "passed", timeMs: 4 },
    { position: 2, result: "passed", timeMs: 5 },
  ],
};

const RESULTS: ConstraintResult[] = [
  {
    constraintCode: "C1",
    verdict: "pass",
    decidedBy: "hard_rule",
    evidence: [],
    modelCall: null,
  },
  {
    constraintCode: "C2",
    verdict: "unsure",
    decidedBy: "fallback",
    reason: "model_off",
    evidence: [],
    modelCall: null,
  },
];

let db: DatabaseSync;
let app: ReturnType<typeof buildApp>;
let lines: string[];
const writeLog = (line: string) => {
  lines.push(line);
};
let student = "";
let labId = "";

beforeEach(async () => {
  db = openDatabase(":memory:");
  migrate(db);
  seedAccounts(db, PASSWORD);
  lines = [];
  app = buildApp(
    createStore({ users: [], labs: [], now: () => T0 }),
    db,
    writeLog,
  );
  const login = async (email: string) =>
    (
      await app.inject({
        method: "POST",
        url: "/auth/login",
        payload: { email, password: PASSWORD },
      })
    ).json().token as string;
  student = await login("student1@leetkob.example");
  const ta = await login("ta1@leetkob.example");
  labId = (
    await app.inject({
      method: "POST",
      url: "/classes/class-a/labs",
      headers: { authorization: `Bearer ${ta}` },
      payload: LAB_BODY,
    })
  ).json().id;
});

afterEach(async () => {
  await app.close();
  db.close();
});

/** Submits through the API, as a student does. */
async function submit(sourceCode = SOURCE): Promise<string> {
  const res = await app.inject({
    method: "POST",
    url: `/labs/${labId}/submissions`,
    headers: { authorization: `Bearer ${student}` },
    payload: { sourceCode },
  });
  expect(res.statusCode).toBe(202);
  return res.json().submissionId;
}

describe("Q19 submission deadlines", () => {
  const after = (ms: number) => new Date(T0.getTime() + ms);
  it("includes each submission for five minutes from its deadline, even without a worker", async () => {
    await submit();
    expect(readJudgeWindow(db, after(299_999))).toEqual({
      eligible: 0,
      onTime: 0,
    });
    expect(readJudgeWindow(db, after(300_000))).toEqual({
      eligible: 1,
      onTime: 0,
    });
    expect(readJudgeWindow(db, after(599_999))).toEqual({
      eligible: 1,
      onTime: 0,
    });
    expect(readJudgeWindow(db, after(600_000))).toEqual({
      eligible: 0,
      onTime: 0,
    });
  });
  it.each([
    ["judged", 60_001, 1],
    ["judged", 300_000, 1],
    ["judged", 300_001, 0],
    ["failed", 20000, 0],
    ["running", null, 0],
  ] as const)("counts %s at %s ms once", async (status, ms, good) => {
    const id = await submit();
    db.prepare(
      "UPDATE submissions SET status=?,finished_at=?,judge_result=?, locked_by=?, lease_until=?,attempts=2 WHERE id=?",
    ).run(
      status,
      ms === null ? null : after(ms).toISOString(),
      status === "judged" ? "wrong_answer" : null,
      status === "running" ? "worker-test" : null,
      status === "running" ? after(360_000).toISOString() : null,
      id,
    );
    expect(readJudgeWindow(db, after(330_000))).toEqual({
      eligible: 1,
      onTime: good,
    });
  });
});
interface Calls {
  sandbox: Parameters<RunInSandbox>[];
  pipeline: Parameters<JudgeConstraints>[];
}

function deps(
  overrides: Partial<WorkerDeps> = {},
): WorkerDeps & { calls: Calls } {
  const calls: Calls = { sandbox: [], pipeline: [] };
  return {
    db,
    queue: QUEUE,
    now: () => T0,
    runInSandbox: async (...args: Parameters<RunInSandbox>) => {
      calls.sandbox.push(args);
      return ACCEPTED;
    },
    judgeConstraints: async (...args: Parameters<JudgeConstraints>) => {
      calls.pipeline.push(args);
      return RESULTS;
    },
    samplePass: () => false,
    ...overrides,
    calls,
  };
}

function status(id: string) {
  return {
    ...(db
      .prepare(
        "SELECT status, judge_result, attempts, locked_by FROM submissions WHERE id = ?",
      )
      .get(id) as Record<string, unknown>),
  };
}

const count = (table: string) =>
  (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

async function until(check: () => boolean, ms = 2000) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error("Timed out waiting.");
    await new Promise((r) => setTimeout(r, 5));
  }
}

describe("stop the worker, submit, start the worker (ARCHITECTURE 4.2)", () => {
  it("keeps the submission queued, then judges it once, with one set of verdicts", async () => {
    const id = await submit(); // no worker is running
    expect(status(id)).toMatchObject({ status: "queued", attempts: 0 });

    const d = deps();
    const worker = startWorker(d, { pollMs: 5 });
    await until(() => status(id).status === "judged");
    await worker.stop();

    expect(status(id)).toMatchObject({
      status: "judged",
      judge_result: "accepted",
      attempts: 1,
      locked_by: null,
    });
    expect(count("verdicts")).toBe(2);
    expect(count("review_items")).toBe(1); // the unsure one
    expect(d.calls.sandbox).toHaveLength(1);

    // Started again, it finds nothing to do and stores nothing more.
    expect(await workOnce(d)).toBe("idle");
    expect(count("verdicts")).toBe(2);
  });

  it("judges several queued submissions in the order they came", async () => {
    const first = await submit("int main() { return 1; }\n");
    const second = await submit("int main() { return 2; }\n");
    const d = deps();
    expect(await workOnce(d)).toBe("judged");
    expect(status(first).status).toBe("judged");
    expect(status(second).status).toBe("queued");
    expect(await workOnce(d)).toBe("judged");
    expect(await workOnce(d)).toBe("idle");
  });

  it("stops: no job is claimed after stop() has resolved", async () => {
    const d = deps();
    const worker = startWorker(d, { pollMs: 5 });
    await worker.stop();
    const id = await submit();
    await new Promise((r) => setTimeout(r, 30));
    expect(status(id).status).toBe("queued");
  });
});

describe("workOnce", () => {
  it("answers idle and runs nothing when the queue is empty", async () => {
    const d = deps();
    expect(await workOnce(d)).toBe("idle");
    expect(d.calls.sandbox).toHaveLength(0);
  });

  it("gives the sandbox the source, the lab's tests in order and the lab's limits", async () => {
    await submit();
    const d = deps();
    await workOnce(d);
    expect(d.calls.sandbox).toEqual([
      [
        SOURCE,
        [
          { position: 1, input: "2\n2 1\n", expectedOutput: "1 2\n" },
          { position: 2, input: "1\n7\n", expectedOutput: "7\n" },
        ],
        { timeLimitMs: 2000, memoryLimitMb: 128 },
      ],
    ]);
  });

  it("gives the pipeline the statement, the constraints and the source, never an identity", async () => {
    await submit();
    const d = deps();
    await workOnce(d);
    expect(d.calls.pipeline).toEqual([
      [
        {
          statement: "# Sort\n\nRead n, then n integers.",
          constraints: [
            {
              code: "C1",
              text: "Do not call `std::sort`.",
              kind: "ban_list",
              bannedNames: ["std::sort"],
              deduction: 3,
            },
            {
              code: "C2",
              text: "Write a merge sort yourself.",
              kind: "semantic",
              bannedNames: [],
              deduction: 4,
            },
          ],
          sourceCode: SOURCE,
          // What the lab's model calls cost so far, for the cost cap (T10). A number, not an identity.
          labSpentUsd: 0,
        },
      ],
    ]);
    const sent = JSON.stringify(d.calls.pipeline);
    for (const who of ["u-st-1", "student1", "Student"]) {
      expect(sent).not.toContain(who);
    }
  });

  it("does not run the pipeline for a submission that is not accepted (FAQ-04)", async () => {
    const id = await submit();
    const d = deps({
      runInSandbox: async () => ({
        result: "wrong_answer",
        tests: [{ position: 1, result: "wrong_answer", timeMs: 3 }],
      }),
    });
    expect(await workOnce(d)).toBe("judged");
    expect(d.calls.pipeline).toHaveLength(0);
    expect(status(id)).toMatchObject({
      status: "judged",
      judge_result: "wrong_answer",
    });
    expect(count("verdicts")).toBe(0);
  });

  it("puts the job back without counting the attempt when the sandbox is unavailable", async () => {
    const id = await submit();
    const d = deps({
      runInSandbox: async () => {
        throw new Error("Cannot connect to the Docker daemon");
      },
    });
    expect(await workOnce(d)).toBe("unavailable");
    expect(d.calls.pipeline).toHaveLength(0);
    expect(status(id)).toMatchObject({
      status: "queued",
      attempts: 0,
      locked_by: null,
    });
  });

  it("fails no submission during a sandbox outage, and judges each once when it is back", async () => {
    const first = await submit("int main() { return 1; }\n");
    const second = await submit("int main() { return 2; }\n");
    let down = true;
    const d = deps({
      runInSandbox: async () => {
        if (down) throw new Error("Cannot connect to the Docker daemon");
        return ACCEPTED;
      },
    });
    for (let i = 0; i < 10; i++) {
      expect(await workOnce(d)).toBe("unavailable");
    }
    expect(status(first)).toMatchObject({ status: "queued", attempts: 0 });
    expect(status(second)).toMatchObject({ status: "queued", attempts: 0 });

    down = false;
    expect(await workOnce(d)).toBe("judged");
    expect(await workOnce(d)).toBe("judged");
    expect(await workOnce(d)).toBe("idle");
    expect(status(first)).toMatchObject({ status: "judged", attempts: 1 });
    expect(status(second)).toMatchObject({ status: "judged", attempts: 1 });
  });

  it("releases the job when the pipeline throws, and stores no verdict", async () => {
    const id = await submit();
    const d = deps({
      judgeConstraints: async () => {
        throw new Error("bug in the pipeline");
      },
    });
    expect(await workOnce(d)).toBe("released");
    expect(status(id).status).toBe("queued");
    expect(count("verdicts")).toBe(0);
  });

  it("marks the job failed after MAX_ATTEMPTS failures of the pipeline", async () => {
    const id = await submit();
    const d = deps({
      judgeConstraints: async () => {
        throw new Error("bug in the pipeline");
      },
    });
    for (let i = 0; i < QUEUE.maxAttempts; i++) {
      expect(await workOnce(d)).toBe("released");
    }
    expect(status(id)).toMatchObject({ status: "failed", attempts: 3 });
    expect(await workOnce(d)).toBe("idle");
  });

  it("drops its work when it lost the lease during the sandbox run, without calling the model", async () => {
    const id = await submit();
    const d = deps({
      runInSandbox: async () => {
        // Another worker took the job while this one was slow.
        db.prepare("UPDATE submissions SET locked_by = 'w2' WHERE id = ?").run(
          id,
        );
        return ACCEPTED;
      },
    });
    expect(await workOnce(d)).toBe("lost");
    expect(d.calls.pipeline).toHaveLength(0);
    expect(status(id)).toMatchObject({ status: "running", locked_by: "w2" });
    expect(count("verdicts")).toBe(0);
  });

  it("writes nothing when the lab is published while it judges", async () => {
    const id = await submit();
    const d = deps({
      judgeConstraints: async () => {
        db.prepare("UPDATE labs SET status = 'published' WHERE id = ?").run(
          labId,
        );
        return RESULTS;
      },
    });
    expect(await workOnce(d)).toBe("lost");
    expect(status(id).status).toBe("running");
    expect(count("verdicts") + count("review_items")).toBe(0);
  });

  it("extends the lease while a long step runs", async () => {
    const id = await submit();
    const leases: string[] = [];
    const d = deps({
      // A lease of 40 ms, so the heartbeat (every quarter of it) runs during the step.
      queue: { ...QUEUE, leaseSeconds: 0.04 },
      now: () => new Date(),
      runInSandbox: async () => {
        for (let i = 0; i < 4; i++) {
          await new Promise((r) => setTimeout(r, 25));
          leases.push(
            (
              db
                .prepare("SELECT lease_until FROM submissions WHERE id = ?")
                .get(id) as { lease_until: string }
            ).lease_until,
          );
        }
        return ACCEPTED;
      },
    });
    expect(await workOnce(d)).toBe("judged");
    expect(new Set(leases).size).toBeGreaterThan(1);
    expect(leases).toEqual([...leases].sort());
  });
});

describe("startWorker after a failure (ARCHITECTURE 4.1)", () => {
  it("waits longer after each failure in a row instead of claiming again at once", async () => {
    const id = await submit();
    let tries = 0;
    const d = deps({
      runInSandbox: async () => {
        tries++;
        // Yield to the timers, as a real call to Docker does.
        await new Promise((r) => setTimeout(r, 0));
        throw new Error("Cannot connect to the Docker daemon");
      },
    });
    const worker = startWorker(d, { pollMs: 5, maxBackoffMs: 40 });
    await new Promise((r) => setTimeout(r, 200));
    await worker.stop();
    // Waits of 5, 10, 20, 40, 40 ... ms give about 7 tries in 200 ms. Without a wait, hundreds.
    expect(tries).toBeGreaterThanOrEqual(3);
    expect(tries).toBeLessThanOrEqual(15);
    expect(status(id)).toMatchObject({ status: "queued", attempts: 0 });
  });

  it("stops at once, even in the middle of a long wait", async () => {
    const d = deps();
    const worker = startWorker(d, { pollMs: 10_000 });
    // The queue is empty, so the worker is now waiting 10 s before it looks again.
    await new Promise((r) => setTimeout(r, 20));
    const started = Date.now();
    await worker.stop();
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe("Q17 structured logs", () => {
  const records = () => lines.map((line) => JSON.parse(line));
  const privateText = "Student One u-st-1 private-source";
  function pipeline(fetchFn: typeof fetch, timeoutMs = 3000) {
    return createPipeline({
      modelOff: false,
      timeoutMs,
      modelClient: createGeminiModelClient({
        apiKey: "test-provider-marker",
        model: "gemini-helium",
        fetchFn,
        retryDelaysMs: [0],
      }),
    });
  }
  it("Q18 sends one private-data-free trace across SQLite, logs and dashboard metrics over OTLP", async () => {
    const packets: Record<string, string[]> = {};
    const receiver = createServer((req, res) => {
      let body = "";
      req.setEncoding("utf8");
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        (packets[req.url!] ??= []).push(body);
        res.setHeader("content-type", "application/json");
        res.end("{}");
      });
    });
    await new Promise<void>((resolve) =>
      receiver.listen(0, "127.0.0.1", resolve),
    );
    try {
      const address = receiver.address();
      if (!address || typeof address === "string") throw Error("Missing port");
      const url = "http://127.0.0.1:" + address.port;
      const api = createTelemetry("api", url, db, 1.5, undefined, 1.3)!;
      const worker = createTelemetry("worker", url)!;
      await app.close();
      app = buildApp(
        createStore({ users: [], labs: [], now: () => T0 }),
        db,
        writeLog,
        api,
      );
      let id = "";
      try {
        id = await submit("int main(){} // " + privateText);
        await api.flush();
        const judgeConstraints = pipeline(
          async () => new Response("private-response", { status: 400 }),
        );
        expect(
          await workOnce(
            deps({ writeLog, judgeConstraints, telemetry: worker }),
          ),
        ).toBe("judged");
        await Promise.all([worker.flush(), api.flush()]);
      } finally {
        await Promise.all([api.shutdown(), worker.shutdown()]);
      }
      const spans = packets["/v1/traces"]!.flatMap(
        (body) => JSON.parse(body).resourceSpans[0].scopeSpans[0].spans,
      ) as {
        name: string;
        traceId: string;
        spanId: string;
        parentSpanId?: string;
      }[];
      const byName = (name: string) => spans.find((s) => s.name === name)!;
      expect(new Set(spans.map((s) => s.traceId)).size).toBe(1);
      expect(byName("queue.wait").parentSpanId).toBe(
        byName("POST /labs/:labId/submissions").spanId,
      );
      expect(byName("worker.judge").parentSpanId).toBe(
        byName("queue.wait").spanId,
      );
      for (const name of [
        "sandbox.run",
        "hard_rule.check",
        "model.call",
        "verdict.store",
      ])
        expect(byName(name).parentSpanId).toBe(byName("worker.judge").spanId);
      expect(packets["/v1/traces"]!.join("")).toContain("gemini-helium");
      const logs = packets["/v1/logs"]!.join("");
      for (const field of [
        id,
        "submission.queued",
        "job.judged",
        byName("worker.judge").traceId,
      ])
        expect(logs).toContain(field);
      const metrics = packets["/v1/metrics"]!.join("");
      for (const name of [
        "requests",
        "queue_depth",
        "queue_oldest_seconds",
        "judge_seconds",
        "model_seconds",
        "checks",
        "lab_spend_usd",
        "lab_cap_usd",
      ])
        expect(metrics).toContain("leetkob_" + name);
      const gauges = packets["/v1/metrics"]!.flatMap(
        (body) => JSON.parse(body).resourceMetrics[0].scopeMetrics[0].metrics,
      ) as { name: string; gauge?: { dataPoints: { asDouble: number }[] } }[];
      const readings = (name: string) =>
        gauges
          .filter((m) => m.name === name)
          .flatMap((m) => m.gauge!.dataPoints.map((p) => p.asDouble));
      expect(readings("leetkob_queue_depth")).toEqual(
        expect.arrayContaining([1, 0]),
      );
      expect(readings("leetkob_lab_cap_usd")).toContain(1.5);
      expect(readings("leetkob_lab_soft_cap_usd")).toContain(1.3);
      expect(readings("leetkob_slo_eligible")).toContain(0);
      expect(readings("leetkob_slo_on_time")).toContain(0);
      expect(metrics).not.toContain(id);
      expect(metrics).toContain("unsure");
      expect(metrics).toContain("error");
      for (const secret of [
        student,
        "private-source",
        "private-response",
        "test-provider-marker",
        "u-st-1",
        "Student One",
        "int main",
        "Read n, then",
      ])
        expect(JSON.stringify(packets)).not.toContain(secret);
    } finally {
      receiver.close();
    }
  });
  function checkPrivacy() {
    const output = lines.join("\n");
    for (const value of [
      student,
      PASSWORD,
      "u-st-1",
      "Student One",
      "student1@leetkob.example",
      "private-source",
      "test-provider-marker",
      "private-path",
      "private-header",
      "private-response",
      LAB_BODY.statementMd,
    ]) {
      expect(output).not.toContain(value);
    }
    expect(output).not.toMatch(
      /"(prompt|sourceCode|headers|studentId|password|evidence|body|authorization)"\s*:/i,
    );
  }

  it("ties submission, sandbox, checks, retry, commit and polling together without request data", async () => {
    const id = await submit(
      'int main(){const char* s="private-source";} // ' + privateText,
    );
    const other = await submit();
    let calls = 0;
    const judgeConstraints = pipeline(async () => {
      if (++calls === 1)
        return new Response("private-response", { status: 429 });
      return Response.json({
        responseId: "private-response",
        candidates: [
          {
            content: { parts: [{ text: '{"verdict":"pass","evidence":[]}' }] },
          },
        ],
        usageMetadata: {
          promptTokenCount: 50,
          candidatesTokenCount: 3,
          thoughtsTokenCount: 7,
        },
      });
    });
    expect(await workOnce(deps({ writeLog, judgeConstraints }))).toBe("judged");
    const response = await app.inject({
      method: "GET",
      url: "/submissions/" + id + "?secret=private-path",
      headers: {
        authorization: "Bearer " + student,
        "x-request-id": "private-header",
      },
    });
    expect(response.statusCode).toBe(200);
    const rows = records().filter((r) => r.submissionId === id);
    expect(rows.map((r) => r.event)).toEqual([
      "submission.queued",
      "job.claimed",
      "sandbox.started",
      "sandbox.completed",
      "constraint.checked",
      "model.completed",
      "constraint.checked",
      "job.judged",
      "http.completed",
    ]);
    expect(
      records()
        .filter((r) => r.submissionId === other)
        .map((r) => r.event),
    ).toEqual(["submission.queued"]);
    for (const r of rows) {
      expect(Number.isFinite(Date.parse(r.time))).toBe(true);
      expect(r.level).toBe("info");
    }
    expect(rows[0]).toMatchObject({
      service: "api",
      httpStatus: 202,
      route: "/labs/:labId/submissions",
      durationMs: expect.any(Number),
    });
    expect(rows[4]).toMatchObject({
      service: "worker",
      decidedBy: "hard_rule",
      constraintCode: "C1",
    });
    expect(rows[5]).toMatchObject({
      service: "worker",
      model: "gemini-helium",
      outcome: "ok",
      httpStatus: 200,
      httpStatuses: [429, 200],
      retryCount: 1,
      latencyMs: expect.any(Number),
      promptTokens: 50,
      completionTokens: 10,
      costUsd: expect.any(Number),
    });
    expect(rows[7]).toMatchObject({
      service: "worker",
      judgeResult: "accepted",
    });
    expect(rows[8]).toMatchObject({
      service: "api",
      httpStatus: 200,
      route: "/submissions/:submissionId",
    });
    checkPrivacy();
    // Show only validated synthetic events when explicitly requested locally.
    if (process.env.Q17_SHOW_LOGS === "1") {
      for (const row of rows) console.log(JSON.stringify(row));
    }
  });

  it.each([
    ["http", 403, [403], "error"],
    ["exhausted", 503, [503, 503], "error"],
    ["network", null, [null], "error"],
    ["timeout", null, [null], "timeout"],
    ["schema", 200, [200], "schema_invalid"],
  ] as const)(
    "records %s without leaking credentials or changing the verdict",
    async (kind, httpStatus, httpStatuses, outcome) => {
      const id = await submit();
      const judgeConstraints = pipeline(
        async () => {
          if (kind === "network") throw new Error(privateText);
          if (kind === "timeout") return new Promise<Response>(() => {});
          if (kind === "schema")
            return Response.json({
              candidates: [
                { content: { parts: [{ text: "private-response" }] } },
              ],
            });
          return new Response("private-response", {
            status: httpStatus!,
            statusText: "private-response",
          });
        },
        kind === "timeout" ? 20 : 3000,
      );
      expect(await workOnce(deps({ writeLog, judgeConstraints }))).toBe(
        "judged",
      );
      expect(
        records().find((r) => r.event === "model.completed"),
      ).toMatchObject({
        level: "warn",
        submissionId: id,
        httpStatus,
        httpStatuses,
        retryCount: httpStatuses.length - 1,
        outcome,
      });
      expect(
        records().find(
          (r) => r.constraintCode === "C2" && r.event === "constraint.checked",
        ),
      ).toMatchObject({ verdict: "unsure" });
      checkPrivacy();
    },
  );

  it("keeps errors, unknown URLs and failed request data out of logs", async () => {
    await app.inject({ method: "GET", url: "/private-path?private-source" });
    await app.inject({
      method: "GET",
      url: "/submissions/private-path",
      headers: { authorization: "Bearer private-header" },
    });
    const id = await submit();
    expect(
      await workOnce(
        deps({
          writeLog,
          runInSandbox: async () => {
            throw new Error(privateText);
          },
        }),
      ),
    ).toBe("unavailable");
    expect(
      await workOnce(
        deps({
          writeLog,
          judgeConstraints: async () => {
            throw new Error(privateText);
          },
        }),
      ),
    ).toBe("released");
    const rows = records();
    expect(rows.some((r) => r.httpStatus === 404 && r.level === "warn")).toBe(
      true,
    );
    expect(rows.some((r) => r.httpStatus === 401 && !r.submissionId)).toBe(
      true,
    );
    expect(
      rows
        .filter((r) => r.level === "error" && r.submissionId === id)
        .map((r) => r.event),
    ).toEqual(["sandbox.unavailable", "job.released"]);
    expect(rows.some((r) => r.event === "job.judged")).toBe(false);
    checkPrivacy();
  });

  it("shows cost_cap without inventing a model call", async () => {
    const id = await submit();
    const judgeConstraints = createPipeline({
      modelOff: false,
      timeoutMs: 500,
      costCapUsd: 0,
      modelClient: createGeminiModelClient({
        apiKey: "test-provider-marker",
        model: "gemini-helium",
        fetchFn: async () => {
          throw new Error("unexpected call");
        },
      }),
    });
    expect(await workOnce(deps({ writeLog, judgeConstraints }))).toBe("judged");
    const rows = records().filter((r) => r.submissionId === id);
    expect(rows.some((r) => r.event === "model.completed")).toBe(false);
    expect(rows.find((r) => r.constraintCode === "C2")).toMatchObject({
      event: "constraint.checked",
      level: "warn",
      reason: "cost_cap",
      verdict: "unsure",
    });
    checkPrivacy();
  });

  it("hides raw errors on API failures", async () => {
    const isolated = buildApp(
      createStore({ users: [], labs: [] }),
      db,
      writeLog,
    );
    isolated.get("/synthetic-error", async () => {
      throw new Error(privateText);
    });
    try {
      const res = await isolated.inject({ url: "/synthetic-error" });
      expect(res.statusCode).toBe(500);
      expect(records().at(-1)).toMatchObject({
        event: "http.completed",
        service: "api",
        level: "error",
        httpStatus: 500,
      });
      checkPrivacy();
    } finally {
      await isolated.close();
    }
  });

  it("does not let a broken log sink change judging or a successful submit", async () => {
    const broken = () => {
      throw new Error("sink down");
    };
    await app.close();
    app = buildApp(
      createStore({ users: [], labs: [], now: () => T0 }),
      db,
      broken,
    );
    const id = await submit();
    expect(
      await workOnce(
        deps({
          writeLog: broken,
        }),
      ),
    ).toBe("judged");
    expect(status(id).status).toBe("judged");
  });
});
