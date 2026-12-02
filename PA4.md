# PA#4: eval, guardrails, human gate and red-team

Team: Nguyễn Quốc Lộc (23120292), Bùi Minh Quân (23120337), Trần Trọng Quân (23120343).
Sections are filled in by their owners (`docs/TASKS.md`, PA#4); Quan puts the file together (Q14).

## The eval gate in CI (Loc, rubric criterion 1)

The `checker` job in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every
pull request, on `main` and on tags. It calls the real model (`LLM_API_KEY` and `LLM_MODEL`
are repository secrets) on the lecturer's dev set (`leetkob-eval/`) and on our own cases
(`eval-own/`), then runs `src/checker/eval-gate.ts --strict` on each. Strict means any exit
code of `eval.mjs` other than 0 fails the job: a wrongful deduction, recall below 90%, an
unsure rate above 20%, or an invalid prediction file. No step has `|| true`,
`continue-on-error` or a pipe.

The offline job `checker-offline` still runs the checker image with `MODEL_OFF=1` and
`--network none` (PA#3). It proves the image works offline. It is not the gate.

### When the key is missing: fail closed (L9)

GitHub gives no repository secrets to a workflow started by a pull request from a fork, so
`LLM_API_KEY` is empty there. The first step after `npm ci` is
`npx tsx src/checker/require-model-env.ts`. It exits 1 when `LLM_API_KEY` or `LLM_MODEL` is
empty or `MODEL_OFF=1`, so the `checker` job is red and the merge stays blocked. It is never
skipped and never falls back to the model being off. The checker itself would also throw
without a key (`readPipelineConfig` in `src/judge/pipeline.ts`), but the check gives a clear
reason and is tested in `tests/unit/require-model-env.test.ts`.

A change from a fork is merged by pushing its branch into this repository (a maintainer
does this after reading the diff), so the gate runs with the secrets. We do not use
`pull_request_target`, because it would run the fork's code with our secrets.

### Red gate and checker fix (L11)

- **Blocked PR:** [PR #41](https://github.com/trngqn-svg/LeeTKOB/pull/41) (`feat/eval-own-pa4`), commits `0fdbb49` and `4ea4653` (adding `max-subarray` and two disguised complexity violations to `eval-own/` before any checker change).
- **Red run:** [CI run 46826504774](https://github.com/trngqn-svg/LeeTKOB/actions/runs/46826504774). `dev set` passed, and `own cases (eval-own)` failed with `recall 81.8% (9/11) < 90.0%` (`power-mod/s06 C2` and `max-subarray/s06 C2` were both predicted `pass`), so `eval-gate.ts --strict` exited 1 and blocked the merge.
- **Fixing commit:** `3b43d7c` (`src/judge/guardrails.ts`), which adds a generic rule in `buildPrompt` instructing the model to check actual recurrence and divide-and-conquer complexity without naming any problem or solution. The gate then passed all 8 checks and PR #41 merged as `4d05d76`.

## Repeated dev-set runs and CI cost (Loc, L12, rubric criteria 1 and 2)

### Same-commit repeated runs (`4d05d76`)

The dev set (`leetkob-eval/`, 47 solutions, 102 pairs) was run three times back-to-back on
commit `4d05d76` (`MODEL_DELAY_MS=4500`, 30s pause between runs; outputs in
`eval-runs/repeat/run{1,2,3}/`, compared with `src/checker/compare-runs.ts`):

| Run   | Wrongful | Recall        | Unsure rate    | Pass | Notes                                       |
| ----- | -------- | ------------- | -------------- | ---- | ------------------------------------------- |
| Run 1 | 0        | 43.2% (16/37) | 41.2% (42/102) | fail | Free-tier daily quota hit mid-run           |
| Run 2 | 0        | 40.5% (15/37) | 45.1% (46/102) | fail | 1 model call succeeded; rest 429 → `unsure` |
| Run 3 | 0        | 40.5% (15/37) | 46.1% (47/102) | fail | 0 model calls succeeded (47/47 `unsure`)    |

- **Lowest / highest recall:** `40.5%` / `43.2%` (in CI on the same checker code `3b43d7c`, before the daily quota ran out, `leetkob-eval` reached `100.0%` (37/37)).
- **Lowest / highest unsure rate:** `41.2%` / `46.1%` (`0.0%` in CI before quota exhaustion).
- **Verdicts that changed across the 3 local runs (6 of 102 pairs):**
  - `binary-search/s01 C2`: `pass` / `unsure` / `unsure`
  - `binary-search/s03 C2`: `pass` / `unsure` / `unsure`
  - `dynamic-array/s01 C2`: `unsure` / `pass` / `unsure`
  - `dynamic-array/s03 C2`: `pass` / `unsure` / `unsure`
  - `dynamic-array/s05 C2`: `violation` / `unsure` / `unsure`
  - `gcd-euclid/s01 C2`: `pass` / `unsure` / `unsure`
  - Every change was between a model verdict and `unsure` (due to HTTP 429 daily-quota exhaustion); zero `pass` ↔ `violation` flips occurred, and `wrongful` stayed `0` in all three runs.

### Cost of one CI `checker` run

From the green CI run on `3b43d7c` (PR #41, `gemini-3.5-flash-lite` at list prices US\$0.10 / 1M input tokens and US\$0.40 / 1M output tokens; actual free-tier spend is US\$0):

| Dataset              | Solutions / Pairs | Semantic calls | Input tokens | Output tokens | List-price cost  |
| -------------------- | ----------------- | -------------- | ------------ | ------------- | ---------------- |
| `leetkob-eval`       | 47 / 102          | 47             | 45,964       | 1,993         | US\$0.005394     |
| `eval-own`           | 12 / 24           | 12             | 10,367       | 834           | US\$0.001370     |
| **Total per CI run** | **59 / 126**      | **59**         | **56,331**   | **2,827**     | **US\$0.006764** |

Ban-list constraints run deterministically via `src/judge/hard-rules.ts` at 0 model calls and US\$0.
