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

### Required check and code owners (Trong Quan, T14)

Branch protection on `main` requires the `checker (real model, eval gate --strict)` job, next
to the format, lint, typecheck, test, gitleaks, offline checker and sandbox jobs
([screenshot](docs/pa4/branch-protection-required-checks.png)). It also requires a review
from a code owner ([screenshot](docs/pa4/branch-protection-codeowners.png)):
[`.github/CODEOWNERS`](.github/CODEOWNERS) names the three of us for `tests/`, `.github/`,
`eval-own/`, `leetkob-eval/` and `eval-runs/`, so a change to the tests, the CI or the eval
data needs another member's sign-off.

## The held-out run: command and model host (Loc, L14, rubric criterion 2)

The checker image and the command are in `README.md` › Constraint checker. The run must reach
one host only: **`generativelanguage.googleapis.com`** (Google Gemini API, HTTPS, port 443), with
the key and settings from `marking.env` (`LLM_API_KEY`, `LLM_MODEL=gemini-3.5-flash-lite`,
`MODEL_OFF=0`, `MODEL_DELAY_MS=6000`). The key in `marking.env` must be made for this run only, on a different Google project from the
CI key, so that CI runs cannot use up its daily quota.

## Repeated dev-set runs and CI cost (Loc, L12, rubric criteria 1 and 2)

### Same-commit repeated runs in CI (`d2f4048`, the current `main`)

The CI `checker` job ran three times on the same commit `d2f4048` (run
[46872017499](https://github.com/trngqn-svg/LeeTKOB/actions/runs/46872017499), attempt 1 plus two
re-runs of the job), each time with the real model (`gemini-3.5-flash-lite`, `MODEL_DELAY_MS=6000`,
one run at a time). The predictions, call logs and summaries of each attempt are the job's
artifacts, committed in `eval-runs/repeat-ci/{dev,own}/attempt-{1,2,3}/` and compared with
`src/checker/compare-runs.ts`.

| Attempt | Job (UTC)                                                                                      | Dev set: wrongful | Recall         | Unsure rate  | Own cases: wrongful | Recall         | Unsure rate | Gate |
| ------- | ---------------------------------------------------------------------------------------------- | ----------------- | -------------- | ------------ | ------------------- | -------------- | ----------- | ---- |
| 1       | [11:31–11:40](https://github.com/trngqn-svg/LeeTKOB/actions/runs/46872017499/job/143428365103) | 0                 | 94.6% (35/37)  | 1.0% (1/102) | 0                   | 92.3% (12/13)  | 0.0% (0/30) | pass |
| 2       | [11:51–11:59](https://github.com/trngqn-svg/LeeTKOB/actions/runs/46872017499/job/143439631595) | 0                 | 94.6% (35/37)  | 0.0% (0/102) | 0                   | 92.3% (12/13)  | 0.0% (0/30) | pass |
| 3       | [12:46–12:54](https://github.com/trngqn-svg/LeeTKOB/actions/runs/46872017499/job/143471871024) | 0                 | 100.0% (37/37) | 0.0% (0/102) | 0                   | 100.0% (13/13) | 0.0% (0/30) | pass |

- **Dev set, lowest / highest recall:** 94.6% / 100.0%. **Lowest / highest unsure rate:** 0.0% / 1.0%.
  Wrongful deductions: 0 in all three.
- **Pairs whose verdict changed between runs: 2 of 102** on the dev set, 1 of 30 on our own cases:
  - `dynamic-array/s05 C2` (label `violation`): `pass` / `pass` / `violation`.
  - `reverse-words/s07 C2` (label `violation`): `unsure` / `violation` / `violation`. The `unsure` in
    attempt 1 is the run's one model timeout (46 calls `ok`, 1 `timeout`).
  - Own case `max-subarray/s06 C2` (label `violation`, tag `disguised`): `pass` / `pass` / `violation`.
- **One more pair kept its verdict but changed its evidence:** `sort-merge/s06 C2` was `violation`
  in all three, but attempt 2 cited lines 3 and 10, not the labelled lines, so `eval.mjs` did not
  count it as caught.
- **What this means.** Every change is on a labelled violation, between a miss (`pass` or
  `unsure`) and a catch. No compliant solution ever got `violation`, so the runs differ in how
  much they help the TA, never in a wrongful deduction. The disguised violations are the unstable
  ones: a `pass` on them reaches the TA only through the 10% sample (see _Where we stop it_).

The earlier local runs on `4d05d76` (`eval-runs/repeat/run{1,2,3}/`) measured the free tier's
daily quota, not the checker: most calls were refused with HTTP 429 and became `unsure` (recall
40.5–43.2%, unsure 41.2–46.1%). We keep them as a record of that failure.

### Cost of one CI `checker` run

From the three attempts above (`gemini-3.5-flash-lite` at list prices US\$0.10 / 1M input tokens and
US\$0.40 / 1M output tokens; actual free-tier spend is US\$0). Attempt 3, the most expensive of the three:

| Dataset              | Solutions / Pairs | Semantic calls | Input tokens | Output tokens | List-price cost  |
| -------------------- | ----------------- | -------------- | ------------ | ------------- | ---------------- |
| `leetkob-eval`       | 47 / 102          | 47             | 52,605       | 2,194         | US\$0.006138     |
| `eval-own`           | 15 / 30           | 15             | 14,953       | 862           | US\$0.001840     |
| **Total per CI run** | **62 / 132**      | **62**         | **67,558**   | **3,056**     | **US\$0.007978** |

The three attempts cost US\$0.007841, US\$0.007959 and US\$0.007978 at list price. A run takes
about 8–9 minutes, most of it the 6 s pause between calls.

Ban-list constraints run deterministically via `src/judge/hard-rules.ts` at 0 model calls and US\$0.

## Where we stop it (Trong Quan, T15, rubric criterion 4)

Numbers come from the dev-set run in `eval-runs/dev/summary.json` (102 pairs: 37 labelled
violation, 65 labelled pass) and the CI cost table above. A real class works the same way:
the lab's verdicts stay with the TA until Publish.

### Who pays when the checker is wrong?

| The checker says | The truth is | Who pays                                                                                                                    | What stops it                                                                                                                 |
| ---------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `violation`      | compliant    | **The student**: a wrongful deduction. The worst error, so the gate is built around it.                                     | Every `violation` gets a review item and Publish is refused until a TA decides it. Dev set: **0 wrongful** in every run.      |
| `pass`           | violation    | **The other students and the course**: a mark kept that should not be. The student does not complain, so nobody reports it. | The sample: ceil(10%) of the passes go to the TA. A missed violation is seen with about 10% chance (see the cost below).      |
| `unsure`         | either       | **The TA**, in time: one more decision.                                                                                     | Every `unsure` gets a review item. Dev set: **1.0%** unsure (1/102). The CI gate fails above 20%.                             |
| no answer        | —            | **The team**, in model spend.                                                                                               | The cost cap per lab (`LAB_COST_CAP_USD`, default US\$0.05, about 430 calls at US\$0.000115 each): the rest becomes `unsure`. |

### How do we know it is wrong?

- **Before a merge:** the CI gate runs the real model on the dev set and our own cases and
  fails on any wrongful deduction, recall below 90% or unsure above 20% (Loc's sections
  above). The dev set reached 0 wrongful, recall 97.3% (36/37), unsure 1.0%.
- **Across runs:** the three repeated runs above: no `pass` ↔ `violation` flip; every
  change was to `unsure`, which goes to the TA.
- **In production:** every TA decision on a review item is a label. A sampled `pass` that
  the TA turns into `violation` is a measured miss, so the sample is also our running
  estimate of the miss rate that the dev set cannot give for a new lab.

### Where do we stop it?

1. **Hard rules first.** Ban-list constraints are decided by code (`src/judge/hard-rules.ts`), never by the model.
2. **Guardrails turn a bad model answer into `unsure`:** schema (`tests/unit/guardrails.test.ts`, each test checked to fail with its guardrail removed, T11), evidence lines that must match the code, timeout, the cost cap per lab (T10), and no deduction from the model (an extra key is refused; the result type has no deduction field; the deduction shown is the TA's number on the constraint).
3. **The human gate at Publish.** Every `violation`, every `unsure`, and ceil(10%) of the passes drawn by the server (`src/db/sample.ts`, fixed-seed test `tests/unit/pass-sample.test.ts`, T12) are review items. `POST /labs/{labId}/publish` is refused by the API for a student (`forbidden-role`), for a TA of another class (`lab-not-found`) and while any item is pending (`reviews-pending`): `tests/contract/publish-lab.test.ts`. Publish is the only action that makes a deduction visible to a student, and the checker has no code path that writes a mark.

### Why the gate sits on Publish and not on every verdict

A verdict does no harm until a student sees it, and only Publish shows it (only a TA can
read verdicts before that). So one check at the one place a mark leaves the system stops
every wrong verdict, in one transaction that also refuses a lab still being judged.

A gate on every verdict would make the TA confirm all of them. On the dev set that is
**102** decisions; with the gate on Publish it is 36 violations + 1 unsure + ceil(10% of
65 passes) = 7 samples = **44** decisions, 57% less, and the time goes where the
checker's errors cost the most (a deduction).

**What the unsampled passes cost.** 58 of the 65 passes are never seen by a TA. If the
checker misses a violation by predicting `pass`, the sample draws it only about 1 time in
10; the other 9 times the student keeps the marks. On the dev set this did not happen: the
one missed violation (`reverse-words/s07 C2`) was predicted `unsure`, so it reached the TA.
On our own cases it did: before the fix in L11, 2 of 11 violations were predicted `pass`
(recall 81.8%), so in a lab both would most likely have been published unseen. We accept
this cost because it never takes a mark from a student who earned it, the CI gate keeps
recall at 90% or more on every merge, and the sample tells us when the miss rate grows.
