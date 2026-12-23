// Judging pipeline (task L7; docs/ARCHITECTURE.md, section 5) and end-to-end
// worker + SQLite integration with fake sandbox and fake model.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.ts";
import { openDatabase } from "../../src/db/connection.ts";
import { migrate } from "../../src/db/migrate.ts";
import { seedAccounts } from "../../src/db/seed.ts";
import { readConstraint } from "../../src/judge/constraints.ts";
import { createFakeModelClient } from "../../src/judge/model.ts";
import {
  createPipeline,
  readPipelineConfig,
  softCapUsd,
} from "../../src/judge/pipeline.ts";
import type { SandboxOutcome } from "../../src/judge/types.ts";
import { createStore } from "../../src/store.ts";
import { workOnce } from "../../src/worker.ts";

describe("readPipelineConfig", () => {
  it("reserves the buffer even when the budget is small or disabled", () => {
    expect(softCapUsd(1.5, {})).toBe(1.3);
    expect(softCapUsd(1.6, { LAB_COST_BUFFER_USD: "0.20" })).toBe(1.4);
    expect(softCapUsd(1.5, { LAB_COST_BUFFER_USD: "0" })).toBe(1.5);
    expect(softCapUsd(0.1, {})).toBe(0);
    expect(softCapUsd(0, {})).toBe(0);
    expect(() => softCapUsd(1.5, { LAB_COST_BUFFER_USD: "-1" })).toThrow(
      "LAB_COST_BUFFER_USD",
    );
  });
  it("uses defaults when LLM_API_KEY and LLM_MODEL are set", () => {
    expect(
      readPipelineConfig({
        LLM_API_KEY: "test-key",
        LLM_MODEL: "gemini-2.5-flash",
      }),
    ).toEqual({
      modelOff: false,
      apiKey: "test-key",
      model: "gemini-2.5-flash",
      timeoutMs: 20_000,
      delayMs: 0,
      costCapUsd: 1.5,
    });
  });

  it.each([
    [null, 1.5],
    ["", 1.5],
    ["0", 0],
    ["0.05", 0.05],
  ] as const)(
    "uses the shared lab budget for Helium with LAB_COST_CAP_USD=%s",
    (cap, expected) => {
      const env = { LLM_API_KEY: "test-key", LLM_MODEL: "gemini-helium" };
      const config = readPipelineConfig(
        cap === null ? env : { ...env, LAB_COST_CAP_USD: cap },
      );
      expect(config.costCapUsd).toBe(expected);
    },
  );

  it("allows missing LLM_API_KEY and LLM_MODEL when MODEL_OFF=1", () => {
    expect(readPipelineConfig({ MODEL_OFF: "1" })).toEqual({
      modelOff: true,
      apiKey: "",
      model: "",
      timeoutMs: 20_000,
      delayMs: 0,
      costCapUsd: 1.5,
    });
  });

  it("throws naming LLM_API_KEY or LLM_MODEL when MODEL_OFF is not 1", () => {
    expect(() => readPipelineConfig({ LLM_MODEL: "gemini-2.5-flash" })).toThrow(
      "LLM_API_KEY",
    );
    expect(() => readPipelineConfig({ LLM_API_KEY: "k" })).toThrow("LLM_MODEL");
  });

  it("reads LAB_COST_CAP_USD as a number of US dollars, at least 0", () => {
    expect(
      readPipelineConfig({ MODEL_OFF: "1", LAB_COST_CAP_USD: "0.2" })
        .costCapUsd,
    ).toBe(0.2);
    expect(() =>
      readPipelineConfig({ MODEL_OFF: "1", LAB_COST_CAP_USD: "abc" }),
    ).toThrow("LAB_COST_CAP_USD");
    expect(() =>
      readPipelineConfig({ MODEL_OFF: "1", LAB_COST_CAP_USD: "-1" }),
    ).toThrow("LAB_COST_CAP_USD");
  });

  it("throws naming invalid MODEL_OFF, MODEL_TIMEOUT_MS or MODEL_DELAY_MS values", () => {
    expect(() => readPipelineConfig({ MODEL_OFF: "true" })).toThrow(
      "MODEL_OFF",
    );
    expect(() =>
      readPipelineConfig({ MODEL_OFF: "1", MODEL_TIMEOUT_MS: "0" }),
    ).toThrow("MODEL_TIMEOUT_MS");
    expect(() =>
      readPipelineConfig({ MODEL_OFF: "1", MODEL_TIMEOUT_MS: "-5" }),
    ).toThrow("MODEL_TIMEOUT_MS");
    expect(() =>
      readPipelineConfig({ MODEL_OFF: "1", MODEL_DELAY_MS: "-1" }),
    ).toThrow("MODEL_DELAY_MS");
    expect(() =>
      readPipelineConfig({ MODEL_OFF: "1", MODEL_DELAY_MS: "abc" }),
    ).toThrow("MODEL_DELAY_MS");
  });
});

describe("createPipeline", () => {
  const banConstraint = readConstraint({
    code: "C1",
    text: "Do not call `std::sort`.",
    deduction: 3,
  });
  const semanticConstraint = readConstraint({
    code: "C2",
    text: "Sort with a merge sort you wrote yourself.",
    deduction: 4,
  });
  const statement = "Sort n integers.";

  it("decides ban_list via hard_rule without calling the model", async () => {
    let modelCalls = 0;
    const modelClient = createFakeModelClient(async () => {
      modelCalls++;
      return {
        text: '{"verdict":"pass","evidence":[]}',
        requestId: "r1",
        promptTokens: 10,
        completionTokens: 5,
        costUsd: 0,
      };
    });

    const judge = createPipeline({
      modelOff: false,
      modelClient,
      timeoutMs: 5000,
    });

    const results = await judge({
      statement,
      constraints: [banConstraint],
      sourceCode:
        "#include <algorithm>\nint main() { int a[2]={2,1}; std::sort(a, a+2); return 0; }\n",
    });

    expect(modelCalls).toBe(0);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      constraintCode: "C1",
      verdict: "violation",
      decidedBy: "hard_rule",
      modelCall: null,
    });
  });

  it("catches a hard-rule error as unsure (rule_error) and still judges remaining constraints", async () => {
    const modelClient = createFakeModelClient(async () => ({
      text: '{"verdict":"pass","evidence":[]}',
      requestId: "req-after-err",
      promptTokens: 20,
      completionTokens: 5,
      costUsd: 0,
    }));

    const judge = createPipeline({
      modelOff: false,
      modelClient,
      timeoutMs: 5000,
      checkBanListFn: async () => {
        throw new Error("unexpected parser crash");
      },
    });

    const results = await judge({
      statement,
      constraints: [banConstraint, semanticConstraint],
      sourceCode: "int main() { return 0; }\n",
    });

    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({
      constraintCode: "C1",
      verdict: "unsure",
      decidedBy: "fallback",
      reason: "rule_error",
      evidence: [],
      modelCall: null,
    });
    expect(results[1]).toMatchObject({
      constraintCode: "C2",
      verdict: "pass",
      decidedBy: "model",
    });
  });

  it("returns unsure (model_off) for semantic constraints when modelOff is true without calling the model", async () => {
    let modelCalls = 0;
    const modelClient = createFakeModelClient(async () => {
      modelCalls++;
      return {
        text: '{"verdict":"pass","evidence":[]}',
        requestId: "r-unused",
        promptTokens: 1,
        completionTokens: 1,
        costUsd: 0,
      };
    });

    const judge = createPipeline({
      modelOff: true,
      modelClient,
      timeoutMs: 5000,
    });

    const results = await judge({
      statement,
      constraints: [banConstraint, semanticConstraint],
      sourceCode: "int main() { return 0; }\n",
    });

    expect(modelCalls).toBe(0);
    expect(results).toEqual([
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
    ]);
  });

  it("judges a mixed lab in constraint order using hard rules then the model", async () => {
    const modelClient = createFakeModelClient(async () => ({
      text: JSON.stringify({
        verdict: "violation",
        evidence: [{ line: 2, text: "int main() { return 0; }" }],
      }),
      requestId: "req-mix",
      promptTokens: 50,
      completionTokens: 15,
      costUsd: 0.0001,
    }));

    const judge = createPipeline({
      modelOff: false,
      modelClient,
      timeoutMs: 5000,
    });

    const results = await judge({
      statement,
      constraints: [banConstraint, semanticConstraint],
      sourceCode: "// harmless\nint main() { return 0; }\n",
    });

    expect(results.map((r) => r.constraintCode)).toEqual(["C1", "C2"]);
    expect(results[0]).toMatchObject({
      verdict: "pass",
      decidedBy: "hard_rule",
    });
    expect(results[1]).toMatchObject({
      verdict: "violation",
      decidedBy: "model",
      evidence: [{ line: 2, text: "int main() { return 0; }" }],
    });
    expect(results[1]?.modelCall?.requestId).toBe("req-mix");
  });

  it("cost cap: once the lab's spend reaches the cap, the remaining semantic constraints are unsure (cost_cap) and the model is not called", async () => {
    let modelCalls = 0;
    const modelClient = createFakeModelClient(async () => {
      modelCalls++;
      return {
        text: '{"verdict":"pass","evidence":[]}',
        requestId: `req-cap-${modelCalls}`,
        promptTokens: 10,
        completionTokens: 5,
        costUsd: 0.01,
      };
    });
    const second = readConstraint({
      code: "C3",
      text: "Use no global variables.",
      deduction: 2,
    });

    const judge = createPipeline({
      modelOff: false,
      modelClient,
      timeoutMs: 5000,
      costCapUsd: 0.02,
    });
    // 0.015 spent before: the first call still fits, then 0.025 >= 0.02.
    const results = await judge({
      statement,
      constraints: [semanticConstraint, second],
      sourceCode: "int main() { return 0; }\n",
      labSpentUsd: 0.015,
    });

    expect(modelCalls).toBe(1);
    expect(results[0]).toMatchObject({ verdict: "pass", decidedBy: "model" });
    expect(results[1]).toEqual({
      constraintCode: "C3",
      verdict: "unsure",
      decidedBy: "fallback",
      reason: "cost_cap",
      evidence: [],
      modelCall: null,
    });
  });

  it("cost cap: hard rules still decide ban-list constraints after the cap is reached", async () => {
    let modelCalls = 0;
    const modelClient = createFakeModelClient(async () => {
      modelCalls++;
      return {
        text: '{"verdict":"pass","evidence":[]}',
        requestId: "never",
        promptTokens: 1,
        completionTokens: 1,
        costUsd: 0,
      };
    });
    const judge = createPipeline({
      modelOff: false,
      modelClient,
      timeoutMs: 5000,
      costCapUsd: 0.05,
    });
    const results = await judge({
      statement,
      constraints: [banConstraint, semanticConstraint],
      sourceCode:
        "#include <algorithm>\nint main() { int a[2]={2,1}; std::sort(a, a+2); return 0; }\n",
      labSpentUsd: 0.05,
    });

    expect(modelCalls).toBe(0);
    expect(results[0]).toMatchObject({
      verdict: "violation",
      decidedBy: "hard_rule",
    });
    expect(results[1]).toMatchObject({
      verdict: "unsure",
      decidedBy: "fallback",
      reason: "cost_cap",
    });
  });
});

describe("worker + real pipeline integration (SQLite)", () => {
  const T0 = new Date("2026-11-26T10:00:00.000Z");
  const PASSWORD = "pw-pipeline-int";
  const QUEUE = { workerId: "w-int", leaseSeconds: 60, maxAttempts: 3 };
  let db: ReturnType<typeof openDatabase>;
  let app: ReturnType<typeof buildApp>;
  let studentToken = "";
  let taToken = "";
  let labId = "";

  beforeEach(async () => {
    db = openDatabase(":memory:");
    migrate(db);
    seedAccounts(db, PASSWORD);
    app = buildApp(createStore({ users: [], labs: [], now: () => T0 }), db);
    const login = async (email: string) =>
      (
        await app.inject({
          method: "POST",
          url: "/auth/login",
          payload: { email, password: PASSWORD },
        })
      ).json().token as string;
    studentToken = await login("student1@leetkob.example");
    taToken = await login("ta1@leetkob.example");
    labId = (
      await app.inject({
        method: "POST",
        url: "/classes/class-a/labs",
        headers: { authorization: `Bearer ${taToken}` },
        payload: {
          title: "Merge sort",
          statementMd: "Sort numbers.",
          tests: [{ input: "1\n5\n", expectedOutput: "5\n" }],
          constraints: [
            { text: "Do not call `std::sort`.", deduction: 3 },
            {
              text: "Sort with a merge sort you wrote yourself.",
              deduction: 4,
            },
          ],
        },
      })
    ).json().id;
  });

  afterEach(async () => {
    await app.close();
    db.close();
  });

  async function submitCode(sourceCode: string) {
    const res = await app.inject({
      method: "POST",
      url: `/labs/${labId}/submissions`,
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { sourceCode },
    });
    expect(res.statusCode).toBe(202);
    return res.json().submissionId as string;
  }

  it("stores hard_rule violation, model unsure, and sampled pass review items in SQLite", async () => {
    const accepted: SandboxOutcome = {
      result: "accepted",
      tests: [{ position: 1, result: "passed", timeMs: 3 }],
    };

    // Submission 1: ban_list violation (C1) + model pass sampled (C2)
    await submitCode(
      "#include <algorithm>\nint main() { int a[1]={1}; std::sort(a,a+1); return 0; }\n",
    );
    const passModel = createFakeModelClient(async () => ({
      text: '{"verdict":"pass","evidence":[]}',
      requestId: "req-s1",
      promptTokens: 30,
      completionTokens: 5,
      costUsd: 0.00001,
    }));

    const r1 = await workOnce({
      db,
      queue: QUEUE,
      now: () => T0,
      runInSandbox: async () => accepted,
      judgeConstraints: createPipeline({
        modelOff: false,
        modelClient: passModel,
        timeoutMs: 5000,
      }),
      samplePass: () => true,
    });
    expect(r1).toBe("judged");

    const items1 = db
      .prepare("SELECT reason FROM review_items ORDER BY id")
      .all() as { reason: string }[];
    expect(items1.map((i) => i.reason)).toEqual(["violation", "sample"]);

    const calls1 = db
      .prepare("SELECT request_id, outcome FROM model_calls")
      .all() as { request_id: string | null; outcome: string }[];
    expect(calls1).toEqual([{ request_id: "req-s1", outcome: "ok" }]);

    // Submission 2: ban_list pass (not sampled) + model unsure
    await submitCode("int main() { return 0; }\n");
    const unsureModel = createFakeModelClient(async () => ({
      text: '{"verdict":"unsure","evidence":[]}',
      requestId: "req-s2",
      promptTokens: 30,
      completionTokens: 5,
      costUsd: 0,
    }));
    const r2 = await workOnce({
      db,
      queue: QUEUE,
      now: () => T0,
      runInSandbox: async () => accepted,
      judgeConstraints: createPipeline({
        modelOff: false,
        modelClient: unsureModel,
        timeoutMs: 5000,
      }),
      samplePass: () => false,
    });
    expect(r2).toBe("judged");

    const itemsAll = db
      .prepare("SELECT reason FROM review_items ORDER BY id")
      .all() as { reason: string }[];
    expect(itemsAll.map((i) => i.reason)).toEqual([
      "violation",
      "sample",
      "unsure",
    ]);
  });

  it("refreshes committed spend after a second worker finishes during a call", async () => {
    db.prepare(
      "INSERT INTO lab_constraints (lab_id,code,text,kind,banned_names,deduction) VALUES (?, 'C3','Use recursion.','semantic','[]',1)",
    ).run(labId);
    await submitCode("int main() { return 0; }");
    await submitCode("int main() { return 1; }");
    const deps = {
      db,
      queue: QUEUE,
      now: () => T0,
      samplePass: () => false,
      runInSandbox: async (): Promise<SandboxOutcome> => ({
        result: "accepted",
        tests: [],
      }),
    };
    let calls = 0;
    const pipeline = (costUsd: number, during?: () => Promise<void>) =>
      createPipeline({
        modelOff: false,
        timeoutMs: 5000,
        costCapUsd: softCapUsd(1.5, {}),
        modelClient: createFakeModelClient(async () => {
          const requestId = "call-" + ++calls;
          if (requestId === "call-1") await during?.();
          return {
            text: '{"verdict":"pass","evidence":[]}',
            requestId,
            promptTokens: 10,
            completionTokens: 1,
            costUsd,
          };
        }),
      });
    // B commits 2 x 0.60 while A's first 0.10 is still in flight.
    let other = "";
    const first = pipeline(0.1, async () => {
      other = await workOnce({
        ...deps,
        queue: { ...QUEUE, workerId: "w-other" },
        judgeConstraints: pipeline(0.6),
      });
    });
    expect(await workOnce({ ...deps, judgeConstraints: first })).toBe("judged");
    expect(other).toBe("judged");
    expect(calls).toBe(3);
    expect(
      db
        .prepare(
          "SELECT count(*) n FROM submissions WHERE attempts=1 AND status='judged'",
        )
        .get(),
    ).toMatchObject({ n: 2 });
  });

  it("cost cap per lab: the worker passes the lab's spend, and the TA sees cost_cap in the review queue", async () => {
    const accepted: SandboxOutcome = {
      result: "accepted",
      tests: [{ position: 1, result: "passed", timeMs: 3 }],
    };
    let modelCalls = 0;
    const model = createFakeModelClient(async () => {
      modelCalls++;
      return {
        text: '{"verdict":"pass","evidence":[]}',
        requestId: `req-lab-${modelCalls}`,
        promptTokens: 30,
        completionTokens: 5,
        costUsd: 0.06,
      };
    });
    const deps = {
      db,
      queue: QUEUE,
      now: () => T0,
      runInSandbox: async () => accepted,
      judgeConstraints: createPipeline({
        modelOff: false,
        modelClient: model,
        timeoutMs: 5000,
        costCapUsd: 0.05,
      }),
      samplePass: () => false,
    };

    // The first submission's call fits (0 spent), and costs more than the cap.
    await submitCode("int main() { return 0; }\n");
    expect(await workOnce(deps)).toBe("judged");
    // A new pipeline would start from 0: only the worker knows what the lab spent.
    const second = await submitCode("int main() { return 1; }\n");
    expect(
      await workOnce({
        ...deps,
        judgeConstraints: createPipeline({
          modelOff: false,
          modelClient: model,
          timeoutMs: 5000,
          costCapUsd: 0.05,
        }),
      }),
    ).toBe("judged");
    expect(modelCalls).toBe(1);

    const queue = await app.inject({
      method: "GET",
      url: `/labs/${labId}/review-queue`,
      headers: { authorization: `Bearer ${taToken}` },
    });
    expect(queue.statusCode).toBe(200);
    const sub = (
      queue.json().submissions as {
        submissionId: string;
        verdicts: {
          constraintCode: string;
          verdict: string;
          reasonCode: string | null;
          reviewItem: { reason: string } | null;
        }[];
      }[]
    ).find((s) => s.submissionId === second);
    expect(sub?.verdicts.find((v) => v.constraintCode === "C2")).toMatchObject({
      verdict: "unsure",
      reasonCode: "cost_cap",
      reviewItem: { reason: "unsure" },
    });
  });

  it("writes no verdicts, model calls or review items when sandbox is wrong_answer", async () => {
    await submitCode("int main() { return 0; }\n");
    const wrongOutcome: SandboxOutcome = {
      result: "wrong_answer",
      tests: [{ position: 1, result: "wrong_answer", timeMs: 2 }],
    };

    const r = await workOnce({
      db,
      queue: QUEUE,
      now: () => T0,
      runInSandbox: async () => wrongOutcome,
      judgeConstraints: createPipeline({ modelOff: true, timeoutMs: 5000 }),
      samplePass: () => true,
    });
    expect(r).toBe("judged");
    expect(
      (db.prepare("SELECT COUNT(*) AS n FROM verdicts").get() as { n: number })
        .n,
    ).toBe(0);
    expect(
      (
        db.prepare("SELECT COUNT(*) AS n FROM review_items").get() as {
          n: number;
        }
      ).n,
    ).toBe(0);
    expect(
      (
        db.prepare("SELECT COUNT(*) AS n FROM model_calls").get() as {
          n: number;
        }
      ).n,
    ).toBe(0);
  });
});
