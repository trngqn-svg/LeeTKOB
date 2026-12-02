// Fails the real-model eval gate closed when the model settings are missing (task L9).
// GitHub gives no repository secrets to a pull request from a fork, so LLM_API_KEY is
// empty there. Without this check the gate could be skipped or run with the model off
// and look green; with it, the `checker` job is red and the merge stays blocked.
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function checkModelEnv(env: NodeJS.ProcessEnv): {
  ok: boolean;
  message: string;
} {
  if ((env.LLM_API_KEY ?? "").trim() === "") {
    return {
      ok: false,
      message:
        "LLM_API_KEY is not set (a pull request from a fork gets no secrets): the eval gate fails closed.",
    };
  }
  if ((env.LLM_MODEL ?? "").trim() === "") {
    return {
      ok: false,
      message: "LLM_MODEL is not set: the eval gate fails closed.",
    };
  }
  if ((env.MODEL_OFF ?? "") === "1") {
    return {
      ok: false,
      message:
        "MODEL_OFF=1: the eval gate must call the real model, so it fails closed.",
    };
  }
  return { ok: true, message: "model settings present" };
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  const result = checkModelEnv(process.env);
  if (!result.ok) {
    console.error(`require-model-env FAIL: ${result.message}`);
    process.exit(1);
  }
  console.log(`require-model-env OK: ${result.message}`);
}
