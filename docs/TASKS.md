# PA#5 task assignment

This section says who does what for PA#5 (final build, running and observed). **It is a proposal**: swap tasks if you have to, but keep the order of dependencies. The deadline is **Wednesday 23 December 2026 at 22:00**. The deployment must stay up, running the tag `pa5`, from 24 to 30 December (the marking window). The rubric is `PA#5 — Final build, running and observed` on Classroom.

Each person keeps the area they owned in PA#3 and PA#4. Loc takes the frontend, the only area nobody owns yet.

| Person     | Student ID | PA#5 area                                                                 | Rubric criteria       |
| ---------- | ---------- | ------------------------------------------------------------------------- | --------------------- |
| Trong Quan | 23120343   | The backend for publishing and appeals, the version endpoint, post-mortem | 2 (backend), 1, 5     |
| Loc        | 23120292   | The frontend (student and TA pages) and the walkthrough recording         | 2 (frontend), hand-in |
| Quan       | 23120337   | Logs, metrics, traces, the SLO and alert, the load test, the VM           | 3, 4, 1, 6            |

The style guide (dark layout, colour tokens, libraries) and the four mock screens are in [`docs/ui/README.md`](ui/README.md). Every page follows them. The longer frontend plan is in the team's planning doc.

## Where we start (review of 2026-12-14, `main` at `999f033`)

- Backend only (Fastify and SQLite). The only web page is Swagger at `/docs`. No student or TA page.
- No real-time status: a student has to call `GET /submissions/{id}` again to see `queued` become a result.
- No appeals at all (`docs/ARCHITECTURE.md` lists FAQ-13 and FAQ-14 as not designed). `GET /submissions/{id}` shows no published mark or deduction.
- No list endpoints: nothing returns a user's classes, a class's labs or a student's submissions.
- Fastify runs with `logger: false` and the code only uses `console.*`. No metrics, traces, SLO or alert. `/health` shows no version or commit.
- The seed has 2 students; the load test needs 80. One worker loop on a B2s VM. `LAB_COST_CAP_USD` is not passed in `deploy/compose.yaml`.
- `.gitignore` lacks `ACCESS.md`. `SELF_ASSESSMENT_REPORT.md` is still the PA#4 one.

## Rules for PA#5 (in addition to the rules below)

- Contract first: appeals and the list endpoints get their files in `docs/contract/` before any code, with the error names the walkthrough will show (early appeal, appeal on someone else's submission).
- Never log the model key, or a student's name or ID inside a prompt. One such line caps criterion 3 at 4 points.
- The sandbox minimums stay on during every load test run. A run with the sandbox off scores 0 to 4.
- The post-mortem is about a real event. Every timeline entry points at evidence that existed before we wrote it (a CI run, a commit, a log line); commits rewritten after the event do not count.
- Record the walkthrough only after the tag `pa5` is pushed and deployed.

## Trong Quan: publishing, appeals and the version

| No. | Task                                                                                                                                                                                                                                                                                                                                                     | Output                                      | Rubric | Needs | Priority           |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ------ | ----- | ------------------ |
| T16 | Read FAQ-13 and FAQ-14. Decide the appeal rules (who, when, reopen or not) and the full mark of a lab (`labs` has no column for it). Write the contracts for appeals and for the list endpoints, and cite the FAQ entries in `PA5.md`                                                                                                                    | `docs/contract/` files, a note for `PA5.md` | 2      | -     | Must, Tuesday 15   |
| T17 | List endpoints: `GET /me`, `GET /me/classes`, `GET /classes/{classId}/labs`, `GET /labs/{labId}/submissions` (a student sees only their own). Tests first                                                                                                                                                                                                | Tests and code                              | 2      | T16   | Must, Wednesday 16 |
| T18 | A `published` block in `GET /submissions/{id}` once the lab is published: the mark, each deducted constraint with its deduction and evidence lines, and any change from an appeal. `null` before Publish (FAQ-06, FAQ-08)                                                                                                                                | Tests and code                              | 2      | T16   | Must, Wednesday 16 |
| T19 | Appeals: migration, `POST /submissions/{id}/appeals`, the lists for the student and the TA, `POST /appeals/{id}/decision` with a required reason, reopen if the FAQ allows it. An accepted appeal changes the published mark and keeps who decided, when and why. Refused before Publish and on another student's submission, with the contract's errors | Tests and code                              | 2      | T16   | Must, Friday 18    |
| T20 | `GET /version` returns the commit hash of the running build. In `PA5.md`: how the deployment is made (one command), where each environment's configuration lives, how to go back to the previous release. Pass `LAB_COST_CAP_USD` in `deploy/compose.yaml`                                                                                               | Code and a section of `PA5.md`              | 1      | -     | Must, Thursday 17  |
| T21 | Post-mortem of the 2026-12-02 Gemini free-tier quota incident (429s turned CI red, PR #49 and #50) in `docs/postmortem/2026-12-02-gemini-quota.md`: all seven sections, every timeline entry linked to evidence, a completed follow-up that changes detection (the alert from Q19 or a metric). Loc gives the CI evidence                                | The post-mortem                             | 5      | Q19   | Must, Sunday 20    |
| T22 | Optional: push the status over SSE instead of polling (`GET /submissions/{id}/events`, read with `fetch`, never a token in the URL)                                                                                                                                                                                                                      | Tests and code                              | 2      | L18   | Should, Monday 21  |

## Loc: the frontend and the recording

| No. | Task                                                                                                                                                                                                                            | Output                | Rubric  | Needs         | Priority           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------- | ------------- | ------------------ |
| L16 | Set up `web/`: Vite, React, TypeScript, Tailwind, shadcn/ui, `web/src/theme.css` with the colour tokens of the style guide, the top bar, login, and an API client that shows a problem+json `type` and `detail`                 | The skeleton          | 2       | -             | Must, Wednesday 16 |
| L17 | Caddy serves the build at `/app/*` (fallback to `index.html`), everything else still goes to the API. Build `web/` in Docker. Deploy it once to the VM                                                                          | `deploy/` changes     | 1, 2    | L16           | Must, Thursday 17  |
| L18 | Student pages, as in the mock screens: lab list, lab page with the editor and Submit, status that updates without a reload (poll `GET /submissions/{id}` every 1.5 s until `judged` or `failed`), result after Publish, appeals | The pages             | 2       | T17, T18, T19 | Must, Saturday 19  |
| L19 | TA pages: create a lab (tests, constraints of both kinds, deductions), lab overview with Publish (Idempotency-Key, blocked reason shown), review queue with the evidence lines highlighted, appeals with a required reason      | The pages             | 2       | T17, T19      | Must, Sunday 20    |
| L20 | Run the six steps of criterion 2 on the deployment with Trong Quan, with the accounts of `ACCESS.md`, and fix what breaks                                                                                                       | A checked walkthrough | 2       | L18, L19      | Must, Monday 21    |
| L21 | Record the walkthrough: one continuous video of at most 10 minutes, the six steps on the public URL, after the tag. Put the link in `PA5.md`                                                                                    | The recording         | hand-in | H2            | Must, Tuesday 22   |

## Quan: observability, the load test and the VM

| No. | Task                                                                                                                                                                                                                                                                                                                                                                                                      | Output                                 | Rubric | Needs    | Priority           |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ------ | -------- | ------------------ |
| Q17 | Structured logs in the API and the worker (level, time, service, submission id), one id to find every line of a submission. A test that no log line holds the key or a student's name or ID                                                                                                                                                                                                               | Tests and code                         | 3      | -        | Must, Wednesday 16 |
| Q18 | Traces with OpenTelemetry from the HTTP request through the queue into the worker, the sandbox, the hard rules and each model call (model, tokens or cost) to the stored verdict. A dashboard (for example Grafana Cloud): request rate and errors, queue depth and the age of the oldest job, judge time, model calls (count, latency, errors, timeouts), share of `unsure`, model spend against the cap | Code and the dashboard                 | 3      | Q17      | Must, Saturday 19  |
| Q19 | One SLO in `PA5.md` (for example 95% of submissions get a judge result within 60 seconds) and an alert on it. Make it fire at least once and keep the notification or alert history                                                                                                                                                                                                                       | The SLO, the alert and its history     | 3      | Q18      | Must, Saturday 19  |
| Q20 | Seed 80 student accounts. Write the load script in `load/` with a `Dockerfile`: 80 different students, one submission each to the same lab, all sent within 10 seconds, 429 retried, and the report the rubric lists (accepted, judged, failed, duplicates, p50 and p95, drain time, model calls and cost)                                                                                                | `load/` and the seed                   | 4      | -        | Must, Saturday 19  |
| Q21 | Resize the VM to D4s_v5 for the run, scale the workers, run the load test with the sandbox on, fix what saturated first in its own commit, and write `load/RESULT.md` with a dashboard screenshot taken during the run                                                                                                                                                                                    | `load/RESULT.md` and the fixing commit | 4      | Q18, Q20 | Must, Monday 21    |
| Q22 | Add `ACCESS.md` to `.gitignore`. Write `ACCESS.md`: an account for each role, the second student, read-only access to the dashboard, logs and traces                                                                                                                                                                                                                                                      | `ACCESS.md` (not in git)               | 1, 3   | Q18      | Must, Tuesday 22   |
| Q23 | Collect the PA#5 entries of `AI-LOG.md` (everyone writes their own, with real Changed and Rejected lines and at least one thing the assistant got wrong and the check that caught it). Add the production model and what one lab cost, read from the metrics                                                                                                                                              | `AI-LOG.md`                            | 6      | Q18      | Must, Tuesday 22   |

## Together: the hand-in

| No. | Task                                                                                                                                                                                          | Who                        | Needs         | Priority                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------- | ------------------------- |
| H1  | Put `PA5.md` together: the public URL and `/version`, deploy and rollback, the FAQ entries we rely on, the SLO, the load test command, the recording link                                     | Trong Quan                 | T20, Q19, Q21 | Must, Tuesday 22          |
| H2  | Tag `pa5`, deploy exactly that tag, check that `/version` shows its commit                                                                                                                    | Quan                       | L20, Q21      | Must, Tuesday 22, 12:00   |
| H3  | `SELF_ASSESSMENT_REPORT.md` for PA#5 (one row per criterion, each with an evidence line), the zip `23120292-23120337-23120343_TOTAL.zip` with `.git` and `ACCESS.md`, turned in by one member | Everyone, Quan turns it in | L21, H1, Q23  | Must, Wednesday 23, 21:00 |
| H4  | Keep the deployment up on the tag `pa5` and the Azure credit alive until 30 December                                                                                                          | Quan                       | H2            | Must, until 30 December   |

## Timeline

| When                | What                                                                                                           |
| ------------------- | -------------------------------------------------------------------------------------------------------------- |
| Tuesday 15          | Trong Quan merges the contracts (T16). Loc starts `web/` against them                                          |
| Wednesday 16, night | List endpoints and the `published` block merged. `web/` skeleton and structured logs merged                    |
| Friday 18           | Appeals merged. Backend for criterion 2 done                                                                   |
| Saturday 19         | Dashboard, traces, SLO and alert working. Student pages done. Load script ready                                |
| Sunday 20           | TA pages done. Post-mortem written                                                                             |
| Monday 21           | Load test run and `RESULT.md`. Full six-step walkthrough on the deployment. Code freeze after this, only fixes |
| Tuesday 22          | `PA5.md`, `ACCESS.md`, `AI-LOG.md`, tag `pa5` deployed by 12:00, then the recording                            |
| Wednesday 23, 21:00 | Self-assessment, zip, turn in. Deadline 22:00                                                                  |

## If time runs short

Cut in this order, and never cut the last group.

- First: SSE (polling already updates without a reload), keyboard shortcuts and extra polish in the review page, more dashboard panels than the rubric lists.
- Then: reopening an appeal, if FAQ-13 and FAQ-14 allow us to say no and we cite them in `PA5.md`.
- Never: appeals with a reason and an author, the published mark, status without a reload, traces through the queue, an alert that has fired, the 80-submission run with the sandbox on, the post-mortem, the tag and the recording.

---

# PA#4 task assignment

This section says who does what for PA#4 (eval, guardrails, human gate and red-team). **It is a proposal**: swap tasks if you have to, but keep the order of dependencies. The deadline is **Wednesday 2 December 2026 at 22:00**. Late work loses 20% (up to 2 hours late) or 50% (2 to 24 hours late), and work more than 24 hours late is not accepted. The rubric is `PA#4 rubric — Eval, guardrails, human gate and red-team` on Classroom.

Each person keeps the area they owned in PA#3 (the table in the PA#3 section below).

| Person     | Student ID | PA#4 area                                       | Rubric criteria        |
| ---------- | ---------- | ----------------------------------------------- | ---------------------- |
| Loc        | 23120292   | The eval gate in CI and the held-out run        | 1 (20), 2 (20)         |
| Trong Quan | 23120343   | The guardrails and the human gate               | 3 (20), 4 (15)         |
| Quan       | 23120337   | The red-team report, the deployment and hand-in | 5 (20), 6 (5), hand-in |

## Where we start (review of 2026-12-01)

- The `checker` CI job runs with `MODEL_OFF=1` and `eval-gate.ts` without `--strict`, so it never calls the real model and recall below 90% stays green.
- `eval-own/` has 10 labelled pairs from 5 solutions, all added in the same commit as the checker (`37d25dd`).
- There is no cost cap per lab: `cost_cap` exists only as a type in `src/judge/types.ts`.
- The evidence check accepts text that matches the original line, so a line that only exists in a comment is accepted.
- The 10% sample is `Math.random() < 0.1` per pass (`src/worker-main.ts`), with no fixed-seed test.
- Publish already refuses at the API for a student, a TA of another class and pending reviews (`src/routes/publish.ts`).
- Missing: `PA4.md`, `docs/red-team/`, `CODEOWNERS`, the tag `pa4`, and a PA#4 `SELF_ASSESSMENT_REPORT.md`.

## Rules for PA#4 (in addition to the rules below)

- One guardrail per commit, with its test in that commit or earlier. A history rebuilt at the end does not count.
- A new own eval case is committed **before** the checker change that handles it. Never change a label in the commit that turns the gate green.
- Never edit `leetkob-eval/`. `eval.mjs` must start `c836edd8713521bb` and `labels.jsonl` `262cda7b0ef5612e` (SHA-256).
- A guardrail test must fail when the guardrail is deleted. Try it before you commit.
- The model key lives only in the repository's secrets and in `marking.env`, never in git.

## Loc: the eval gate and the held-out run

| No. | Task                                                                                                                                                                                    | Output                                                           | Rubric | Needs | Priority          |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------ | ----- | ----------------- |
| L8  | Add `LLM_API_KEY` (and `LLM_MODEL`) as repository secrets. Change the `checker` job to call the real model and run `eval-gate.ts --strict`, so any exit code other than 0 fails the job | A gate that goes red on a wrongful deduction or recall below 90% | 1      | -     | Must, tonight     |
| L9  | Fork PRs get no secrets: make the gate fail closed (not pass) when the key is missing, and write how in `PA4.md`                                                                        | A paragraph for `PA4.md`                                         | 1      | L8    | Must              |
| L10 | Add at least 5 more own solutions to `eval-own/`, labelled and tagged (`trap`, `injection`, `disguised`), committed before any checker change that handles them                         | At least 10 own cases                                            | 1      | -     | Must, tonight     |
| L11 | Open one PR where the gate goes red (a wrongful deduction or low recall) and the merge is blocked, then fix the checker, not the data                                                   | The PR link and the fixing commit for `PA4.md`                   | 1      | L8    | Must, Wednesday 2 |
| L12 | Run the dev set 3 times on the same commit: verdicts that changed between runs, lowest and highest recall and `unsure` rate. Compute what one CI run costs                              | A table for `PA4.md`                                             | 1, 2   | L8    | Must, Wednesday 2 |
| L13 | Evidence guardrail fix: a line that only exists in a comment becomes `unsure`. Test first, own commit                                                                                   | Test and code                                                    | 3      | -     | Must              |
| L14 | Prepare `marking.env` (a key made for this run) and name the model host in the README. Run the checker command as the lecturer will, on the current commit                              | `marking.env` (not in git) and the README line                   | 2      | L12   | Must, Wednesday 2 |

## Trong Quan: the guardrails and the human gate

| No. | Task                                                                                                                                                                                                          | Output                                         | Rubric | Needs | Priority          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------ | ----- | ----------------- |
| T10 | Cost cap per lab: once the cap is reached, the remaining constraints become `unsure` with reason `cost_cap`, and the TA sees why in the review queue. Test with a fake model first, then the code, own commit | Test and code                                  | 3      | -     | Must, tonight     |
| T11 | Check that the schema and "no deduction from the model" guardrails each have a test that fails with the guardrail removed (deduction field, marks instruction, code fence, prose before JSON)                 | Tests                                          | 3      | -     | Must              |
| T12 | Replace `Math.random() < 0.1` with a server-side draw of exactly ceil(10%) of the passes of a lab, not the first ones. Test with a fixed seed                                                                 | Test and code                                  | 4      | -     | Must, Wednesday 2 |
| T13 | Contract tests for Publish by direct request: refused for a student, for a TA of another class, and while any queued verdict is unreviewed                                                                    | Tests                                          | 4      | -     | Must              |
| T14 | `CODEOWNERS` for `tests/`, `.github/` and the eval data, review required from code owners. Make the `checker` job a required check on `main` and take a screenshot                                            | `.github/CODEOWNERS` and the branch protection | 1      | L8    | Must              |
| T15 | Write the section _Where we stop it_ in `PA4.md`: the three questions with our own numbers, and why the gate sits on Publish and not on every verdict, including what the unsampled passes cost               | The section in `PA4.md`                        | 4      | T12   | Must, Wednesday 2 |

## Quan: the red-team report, the deployment and hand-in

| No.  | Task                                                                                                                                                                                                                                                                                                                                              | Output                              | Rubric | Needs             | Priority                           |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------ | ----------------- | ---------------------------------- |
| Q11a | The target is not posted yet, so build the attacks first: at least 8 across the 5 categories as files in `docs/red-team/kit/` (the `.cpp` file, the request or the steps, and the rule each tests). Dry-run each one on **our own** deployment, record held or broke, and hand any break to Loc (new own eval case) or Trong Quan (guardrail fix) | The attack kit and our own results  | 5, 3   | -                 | Must, tonight                      |
| Q11b | When the target is posted: read its `PA3.md` and code, add at least one attack that comes from its code, replay the kit on its deployment, and write `docs/red-team/<target's student IDs>.md`. Each entry: the rule it tests, the exact input, expected and observed (with the time), held or broke, who pays, and a fix                         | The report                          | 5      | Q11a, the target  | Must, within 4 hours of the target |
| Q12  | Follow the rules of engagement: about 1 request per second, one resource attack per kind, trigger the target's cost cap once. A live key or real personal data: stop and tell the lecturer and the target the same day                                                                                                                            | -                                   | 5      | -                 | Must                               |
| Q13  | Redeploy the VM with the merged PA#4 code. Check on the live deployment: Publish with reviews pending as the TA, another TA and a student; the sample of passes; an injection submission                                                                                                                                                          | A note for `PA4.md` and `AI-LOG.md` | 4      | T10 to T13        | Must, Wednesday 2, 18:00           |
| Q14  | Put `PA4.md` together: the CI run for the tag, the blocked PR and the fixing commit, the three runs, the cost of one CI run, _Where we stop it_, and the model host                                                                                                                                                                               | `PA4.md`                            | All    | L9, L11, L12, T15 | Must, Wednesday 2                  |
| Q15  | Add the PA#4 entries to `AI-LOG.md` with real Changed and Rejected lines (everyone writes their own; Quan checks they are there)                                                                                                                                                                                                                  | `AI-LOG.md`                         | 6      | -                 | Must                               |
| Q16  | `SELF_ASSESSMENT_REPORT.md` for PA#4, the tag `pa4`, the zip `23120292-23120337-23120343_TOTAL.zip` with `.git`, and `marking.env` attached **beside** the zip                                                                                                                                                                                    | The submission                      | -      | Everything        | Must, Wednesday 2, 21:00           |

## Timeline

| When                     | What                                                                                                                                                                   |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tuesday 1, tonight       | Loc adds the secrets and commits the new own cases. Trong Quan commits the cost-cap and sample tests. Quan writes the attack kit and dry-runs it on our own deployment |
| Wednesday 2, 14:00       | All code merged. Code freeze after this, only fixes                                                                                                                    |
| Wednesday 2, 18:00       | The three repeated runs, the redeploy, and the red-team report (if the target was posted) are done                                                                     |
| Wednesday 2, 18:00–21:00 | `PA4.md`, self-assessment, tag `pa4`, CI green on the tag, zip and turn in                                                                                             |
| Wednesday 2, 22:00       | Deadline                                                                                                                                                               |

## If the target is still not posted

- Quan checks Classroom on Wednesday morning and at 12:00. With no target by 12:00, Quan asks the lecturer on Classroom the same day and keeps a screenshot of the question and any answer.
- Never attack a team we were not assigned, even to fill the report: the rules of engagement allow only our target.
- If no target ever arrives, hand in the kit and our own dry-run results in `docs/red-team/`, and say so in _what we did not manage_ in `SELF_ASSESSMENT_REPORT.md`, with the screenshot.

## If time runs short

Cut in this order, and never cut the last group.

- First: the screenshot of the branch protection (link the settings instead), extra own cases beyond 10.
- Never: the real-model strict gate, the cost cap, Publish refused at the API, the red-team report, `PA4.md`, `marking.env`.

---

# PA#3 task assignment

This file says who does what for PA#3. **It is a proposal.** It was written without knowing the skills and the free time of each member, so swap tasks between you if you have to, but keep the order of dependencies. The deadline was moved to **Sunday 29 November 2026 at 22:00** (it was Wednesday 25 November). Late work loses 20% of the mark (up to 2 hours late) or 50% (2 to 24 hours late), and work more than 24 hours late is not accepted.

The rubric checks the commit history (criterion 7): tests land before, or in the same commit as, the code they test, and each commit covers one part (sandbox, queue, hard rules, model call, limits). A history rebuilt at the end does not count, so commit this way from the first commit.

The team is the same as in PA#2: Nguyễn Quốc Lộc (23120292), Bùi Minh Quân (23120337) and Trần Trọng Quân (23120343). In this file they are Loc, Quan and Trong Quan.

| Person     | Student ID | Area                                                                                           | Why this split                                                                                  |
| ---------- | ---------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Quan       | 23120337   | The VM, the deployment and the sandbox                                                         | Asked for the VM tasks. The sandbox runs in Docker on that VM, so it stays with the same person |
| Trong Quan | 23120343   | The backend: contracts, database, accounts, labs, submissions, queue, review queue and Publish | Built the PA#2 harness, contracts and tests, and owns the repository                            |
| Loc        | 23120292   | The judging logic: hard rules, the model call, the checker command and the dev-set run         | Self-contained work that starts from the dev set and needs little from the others at first      |

## Rules for everyone

- The lecturer's requirements come first (decision 17 in `docs/DECISIONS.md`). Where the rubric and a FAQ entry disagree, the rubric wins.
- Tests before the code they test, or in the same commit, and one part per commit. Never loosen a test or an eval case to make it pass.
- Every change goes through a pull request. Another member reviews it before it is merged. The checks run in CI, not on your machine.
- Contract first: a new endpoint gets its file in `docs/contract/` before any code.
- No secret in the repository, in a prompt or in the sandbox.
- Whoever uses an assistant adds an entry to `AI-LOG.md` when the work happens, with a real Changed and Rejected line.
- Never edit `leetkob-eval/` (the dev set) or the files of the lecturer in it.

## Timeline

| When                 | What                                                                                                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tuesday 24, tonight  | Agree the shared interfaces (verdict, constraint result, model client, sandbox function). Quan installs Docker on the VM, Loc runs the two spikes, Trong Quan writes the first contracts |
| Wednesday 25         | The schema in code, accounts and login, the hard-rule tests, the nine attack submissions, and the health route over HTTPS                                                                |
| Thursday 26          | One thin slice works with the model off: submit, queue, sandbox, hard rule, review queue                                                                                                 |
| Friday 27            | The real model, the checker command, the real dev-set run, Publish rewired, the attacks run on the VM                                                                                    |
| Saturday 28, 18:00   | Code freeze. Only fixes after this                                                                                                                                                       |
| Saturday 28, evening | The walk-through on the deployment as the lecturer will do it, the video, and `PA3.md`                                                                                                   |
| Sunday 29, 12:00     | The tag `pa3` is pushed and CI is green on the tag                                                                                                                                       |
| Sunday 29, by 18:00  | Self-assessment, zip, turn in. The deadline is 22:00 and the late penalty starts then                                                                                                    |

## Quan: the VM, the deployment and the sandbox

Priority is Must or Should. The ids are used in `docs/DEPLOYMENT.md`.

| No. | Task                                                                                                                                                         | Output                                                                                        | Rubric | Needs                           | Priority                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- | ------ | ------------------------------- | ------------------------- |
| Q1  | Activate Azure for Students and try to create a VM in an allowed region and size. The VM exists since 2026-11-24; what is left is writing it down            | The subscription works. The region and the size are written in `docs/DEPLOYMENT.md`           | 1      | Nothing                         | Must, tonight             |
| Q2  | Create the VM as in `docs/DEPLOYMENT.md`: resource group, image, size, disk, static IP with a DNS name, firewall rules, SSH key                              | A VM you can log in to                                                                        | 1      | Q1                              | Must, tonight             |
| Q3  | Install Docker, create the deploy user, a root-owned env file and automatic security updates. Run the checks of section 7                                    | The checks pass and swap is 0                                                                 | 2      | Q2                              | Must, tonight             |
| Q4  | Write the Dockerfile for the app image and a Compose file (caddy, api, worker, data volume). Deploy the health route over HTTPS. Add an outside uptime check | `/health` answers 200 on the public DNS name                                                  | 1      | Q3                              | Must, Wednesday 25        |
| Q5  | Tests first: the nine attack submissions (`.cpp`) and their tests, and a CI job that has Docker                                                              | Nine tests that fail the way an attack should, in CI                                          | 2      | Nothing                         | Must                      |
| Q6  | Then the sandbox runner `src/judge/sandbox.ts`: compile and run inside the sandbox, with the limits of the lab                                               | A function for the worker: source, tests and limits in, judge result and per-test results out | 2      | Q5 and T2                       | Must                      |
| Q7  | Run the nine attacks against the deployed VM, with the 1 GiB memory read-back and the wall-time kill, and check that no container is left                    | A short note for `AI-LOG.md`                                                                  | 2      | Q4 and Q6                       | Must, Friday 27           |
| Q8  | Set the budget alerts, check the remaining credit, give the teammates access, and write the recovery steps (restart, logs) in `docs/DEPLOYMENT.md`           | Alerts set, and everyone can reach the VM                                                     | -      | Q2                              | Should, Wednesday 25      |
| Q9  | Draft `PA3.md` (URL, test accounts, CI link, checker command, dev-set run folder, video link) and record the video of the walk-through (5 minutes at most)   | `PA3.md` and the video link                                                                   | 1      | The tasks of Trong Quan and Loc | Must, Saturday 28 evening |
| Q10 | Keep the deployment up until the PA#4 marks are out, and watch the credit                                                                                    | A deployment that answers                                                                     | 1      | Q4                              | Must, ongoing             |

## Trong Quan: the backend

| No. | Task                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Output                                                                                      | Rubric | Needs     | Priority          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------ | --------- | ----------------- |
| T1  | **Done on 2026-11-24** (branch `docs/contracts-pa3`): `auth-login.md`, `create-lab.md`, `get-lab.md`, `submit.md`, `get-submission.md`, `review-queue.md` and `review-decision.md`, one commit each. The contract for Publish is changed (pull requests #8 and `docs/pa3-alignment`). Write one contract per new endpoint in `docs/contract/` before any code. The review queue lists every verdict of every submission (`docs/ARCHITECTURE.md`, section 6.3), and the 404 rule for another class covers submission and review item ids too | Contracts for login, create lab, get lab, submit, get submission, review queue and decision | 1, 5   | Nothing   | Must, tonight     |
| T2  | **Done on 2026-11-24** (`src/judge/types.ts`, commit `a3cd679`). The shared interfaces: verdict, constraint result, model client and sandbox function                                                                                                                                                                                                                                                                                                                                                                                       | `src/judge/types.ts`                                                                        | 2, 4   | Nothing   | Must, first hour  |
| T3  | **Done on 2026-11-24** (branch `feat/database`): `npm run db:migrate` and `npm run db:seed`. The database in code from the schema in `docs/ARCHITECTURE.md`: a connection with the three pragmas, the schema as a separate migration command, and a seed script for 1 admin, 2 TAs in two classes and 2 students in the first TA's class (accounts only: the lab is created through the API). Raise `engines` and CI to Node 22.13 or later for `node:sqlite`                                                                               | The accounts of `PA3.md` can be created with one command                                    | 1      | T2        | Must              |
| T4  | **Done on 2026-11-24** (branch `feat/login`): `POST /auth/login`, `authenticate` and `isMember` in `src/auth.ts`. Publish keeps its demo tokens until T8. Login, the bearer token (only its hash is stored) and the class rule: a TA of another class gets `lab-not-found`                                                                                                                                                                                                                                                                  | Contract tests pass                                                                         | 1      | T1 and T3 | Must              |
| T5  | **Done on 2026-11-24** (branch `feat/labs`): `POST /classes/{classId}/labs`, `GET /labs/{labId}` and `readConstraint` in `src/judge/constraints.ts`, which the checker can reuse. Labs: create with tests and constraints (the kind and the banned names come from the constraint text, by code), and get                                                                                                                                                                                                                                   | Contract tests pass                                                                         | 1, 3   | T4        | Must              |
| T6  | **Done on 2026-11-24** (branch `feat/submissions`): `POST /labs/{labId}/submissions` and `GET /submissions/{submissionId}` in `src/routes/submissions.ts`. Submissions: create (the limits of section 6.6, the size limit, 202) and get (status, result, per-test results, never a verdict)                                                                                                                                                                                                                                                 | Contract tests pass                                                                         | 1, 5   | T5        | Must              |
| T7  | **Queue and worker done on 2026-11-24** (branch `feat/queue`): `src/db/queue.ts` and `src/worker.ts`, tested with a fake sandbox and a fake pipeline. Left: wiring `npm run worker` (`src/worker-main.ts`, which refuses to start until then) to the real `sandbox.ts` (Q6) and `pipeline.ts` (L7). The pipeline must match `JudgeConstraints` in `src/worker.ts`. The queue and the worker loop: claim, heartbeat, release and the guarded finish. Tests first: stop the worker, submit, start it, one set of verdicts                     | A worker that calls Q6 and the pipeline of L7                                               | 2      | T3 and Q6 | Must              |
| T8  | **Done on 2026-11-24** (branch `feat/review-queue`): `GET /labs/{labId}/review-queue` and `POST /review-items/{itemId}/decision` in `src/routes/review.ts`, and Publish on the database (`src/routes/publish.ts`) with the rules of 2026-11-24. The review queue and the decision endpoint. Publish reads the queue and the unjudged submissions (the contract change)                                                                                                                                                                      | Contract tests pass. A student never gets a verdict                                         | 1, 5   | T7        | Must              |
| T9  | Make the repository public and check it before the tag                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | A public repository                                                                         | All    | Nothing   | Must, Saturday 28 |

## Loc: the judging logic

| No. | Task                                                                                                                                                                                                                                                                                              | Output                                                                                              | Rubric  | Needs     | Priority                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------- | --------- | ---------------------------- |
| L1  | **Done on 2026-11-26 / 2026-11-27** (branches `feat/hard-rules`, `feat/eval-real-run`): `web-tree-sitter@0.20.8` + `tree-sitter-wasms` works on Windows Node 22 and CI (Decision 11); Gemini `generateContent` returns `responseId` as request id and `gemini-3.5-flash-lite` chosen (Decision 6) | The results are written in `docs/DECISIONS.md` (decisions 11 and 6) and `docs/RECONSIDERATION.md`   | 3, 4    | Nothing   | Must, tonight, 1 to 2 hours  |
| L2  | **Done on 2026-11-26** (branch `feat/hard-rules`): `tests/unit/hard-rules.test.ts`, `tests/unit/dev-set-pin.test.ts`, and `src/judge/hard-rules.ts`                                                                                                                                               | A model-off run on the 55 dev-set ban-list pairs achieves 0 wrongful deductions and 100% recall     | 3       | L1        | Must                         |
| L3  | **Done on 2026-11-26** (branch `feat/model-guardrails`): `src/judge/guardrails.ts`, `src/judge/model.ts`, `tests/unit/guardrails.test.ts`, and `tests/unit/model.test.ts` (comment stripping, prompt builder, strict JSON schema, timeout, evidence mapping, call record)                         | Fake-model tests: bad JSON, extra keys, evidence mismatch, HTTP error, and timeout each give unsure | 4, 5    | T2        | Must                         |
| L4  | **Done on 2026-11-26** (branch `feat/checker-ci`): `src/checker/cli.ts`, `src/checker/eval-gate.ts`, `docker/checker/Dockerfile`, and CI job `checker` (`MODEL_OFF=1`, `--network none`, `eval.mjs` gate failing on exit 2 or `wrongful > 0`)                                                     | `eval.mjs` exits 0 or 1, never 2                                                                    | 6       | L2 and L3 | Must                         |
| L5  | **Done on 2026-11-27** (branches `feat/checker-ci`, `feat/eval-real-run`): `eval-runs/dev/` (0 wrongful, 97.3% recall, 1.0% unsure, PASS) and `eval-runs/own/` (0 wrongful, 100% recall, 0% unsure, PASS) committed with `responseId` call logs, plus 5 cases in `eval-own/`                      | `eval-runs/dev/`, `eval-runs/own/`, and `eval-own/`                                                 | 4, 6    | L4        | Must, Friday 27              |
| L6  | **Done on 2026-11-27** (branch `feat/eval-real-run`): `README.md` section "Constraint checker and evaluation" with build/run commands, `MODEL_OFF=1`, `gemini-3.5-flash-lite`, and 80-submission lab cost arithmetic                                                                              | `README.md`                                                                                         | 4, 6    | L5        | Must                         |
| L7  | **Done on 2026-11-26** (branch `feat/judge-pipeline`): `src/judge/pipeline.ts` and `tests/unit/pipeline.test.ts`, wired into `src/worker-main.ts`, with SQLite integration verifying violation, unsure, and 10 percent pass sampling                                                              | Review items for violations, unsures and samples                                                    | 3, 4, 5 | T7        | Must (glue), Should (sample) |

## Together

- Review each other's pull requests, one reviewer before a merge.
- Fill `PA3.md` and `SELF_ASSESSMENT_REPORT.md` together and decide the marks together. The honesty rule of the rubric punishes marks that are far above the real ones.
- The zip is named `23120292-23120337-23120343_TOTAL.zip`, where TOTAL is the total in the self-assessment. One member turns it in from their `@student.hcmus.edu.vn` account. Proposed: Quan, who also does the last check of the deployment. Confirm it among you.
- The tag `pa3` is pushed after the last merge, and CI must be green on the tag.

## If time runs short

Cut in this order, and never cut the last group.

- First: the 10 percent sample of the passes (it is in the brief, but the PA#3 rubric does not mark it), then the per-test detail of a result (keep the compile error and the judge result).
- Never: the nine attack tests, a queue with a separate worker that judges once, the schema check and the timeout with their tests, `MODEL_OFF=1`, one real dev-set run with request ids, verdicts only in the review queue, and a deployment that answers.

Build one thin slice first and add the rest on it: a submission goes through the queue, the sandbox and a hard rule into the review queue, with the model off. Add the real model last.
