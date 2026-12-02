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
