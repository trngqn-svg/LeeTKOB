// The real-model eval gate fails closed when the model settings are missing (task L9).
// A pull request from a fork gets no repository secrets, so LLM_API_KEY is empty there.
// No real model is called: the check only reads the environment it is given.
import { describe, expect, it } from "vitest";
import { checkModelEnv } from "../../src/checker/require-model-env.ts";

describe("checkModelEnv", () => {
  it("fails when LLM_API_KEY is missing, empty or blank", () => {
    for (const key of [undefined, "", "   "]) {
      const env: NodeJS.ProcessEnv = { LLM_MODEL: "some-model" };
      if (key !== undefined) env.LLM_API_KEY = key;
      const result = checkModelEnv(env);
      expect(result.ok).toBe(false);
      expect(result.message).toContain("LLM_API_KEY");
    }
  });

  it("fails when LLM_MODEL is missing or blank", () => {
    for (const model of [undefined, " "]) {
      const env: NodeJS.ProcessEnv = { LLM_API_KEY: "k" };
      if (model !== undefined) env.LLM_MODEL = model;
      const result = checkModelEnv(env);
      expect(result.ok).toBe(false);
      expect(result.message).toContain("LLM_MODEL");
    }
  });

  it("fails when MODEL_OFF=1, because the gate must call the real model", () => {
    const result = checkModelEnv({
      LLM_API_KEY: "k",
      LLM_MODEL: "m",
      MODEL_OFF: "1",
    });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("MODEL_OFF");
  });

  it("passes when both are set, and never echoes the key", () => {
    const result = checkModelEnv({
      LLM_API_KEY: "secret-value-123",
      LLM_MODEL: "m",
    });
    expect(result.ok).toBe(true);
    expect(result.message).not.toContain("secret-value-123");
  });
});
