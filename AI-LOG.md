# AI-LOG

## 2026-11-08 — PA#2 harness: repo setup, CI, permissions

Tool: Claude Code (Opus).
Asked for: set up Node/TypeScript/Fastify with lint, format check, type check and tests as one npm script each, a GitHub Actions workflow that runs the same scripts, a rules file, and permissions.
Kept: the npm scripts, one CI job per check (a matrix) so branch protection can require each one by name, the gitleaks job over the full history.
Changed: while checking its own work, the assistant ran `npm run format:check | tail` and read the result as green, but Prettier had failed. The pipe returned `tail`'s exit code, not Prettier's. We changed the local run to read each exit code directly, made sure CI has no pipe, `|| true` or `continue-on-error`, and added a line to `AGENTS.md` › Never.
Rejected: nothing. We reviewed the scripts and the workflow and kept them.
By hand: created the GitHub repository. Turned on branch protection for `main` in the web UI (5 required checks, no bypass). Opened PR #1 and PR #2, closed #2 unmerged, merged #1 with a merge commit. Took the screenshots in `docs/pa2/`.

## 2026-11-08 — contract for `POST /labs/{labId}/publish`

Tool: Claude Code (Opus).
Asked for: a contract for the publish endpoint with roles, ownership, RFC 9457 errors and idempotency, in `docs/contract/publish-lab.md`.
Kept: 404 (not 403) for a TA of another class, with the same body as a missing lab. Two-layer idempotency (Idempotency-Key replay, plus 200 on a lab that is already published). Errors are not stored.
Changed: the first draft gave no `title` per error type, so the tests would have had to copy titles from the code. We added a `title` column so the tests copy from the contract. We also found that Fastify parses the body before the handler runs, so 415 and invalid JSON come before 401. We wrote that into the "Order of checks" section instead of hiding it, and added a Never rule against Fastify schemas on contracted routes.
Rejected: nothing.
By hand: read the contract and checked it against the class brief (TA only, own class only; refuse while reviews are pending; safe to repeat).

## 2026-11-08 — contract tests

Tool: Claude Code (Opus).
Asked for: tests that follow the contract: each error type, ownership, idempotency, order of checks.
Kept: 39 tests with `app.inject()`. Expected status and title are copied from the contract, not imported from `src/`.
Changed: the "no body" test passed `body: undefined`, and the helper's destructuring default replaced it with `{ confirm: true }`. The test was sending a body and failing for the wrong reason. The test helper was wrong, not the code: we fixed the helper to use `null` and touched no `src/` file. Added to `AGENTS.md` › Never.
Verified the tests bite: changing `reviews-pending` from 409 to 400 in `src/problems.ts` turns `npm test` red. Recorded as PR #2.
Rejected: nothing.
By hand: checked that PR #2 went red in CI and that the merge was blocked.

## 2026-11-08 — rules file renamed to AGENTS.md

Tool: Claude Code (Opus).
Asked for: rename `CLAUDE.md` because not every member uses Claude.
Kept: `AGENTS.md` holds the rules. Copilot, Cursor and Codex read it directly.
Changed: Claude Code does not read `AGENTS.md` on its own. A plain rename would have left Claude without rules, so `CLAUDE.md` now contains only `@AGENTS.md` (an import). There is one source and no copy that can drift.
Rejected: keeping the rules only in `CLAUDE.md`. Not every member uses Claude.
By hand: the decision to rename.

## 2026-11-08 — PR #1: `GET /health` and a red check on purpose

Tool: Claude Code (Opus).
Asked for: a small first change to go through a pull request, so we could show branch protection stopping a red PR.
Kept: the `/health` route and its unit test (`047ad61`).
Changed: the first commit was left with an unused import and a missing semicolon on purpose, so `lint` and `format:check` went red. The fix (`113a536`) came right after. This failure was planted to show the gate, not found by accident.
Rejected: nothing.
By hand: opened PR #1, checked that the merge button was blocked while two required checks were red, merged it after they went green.

## 2026-11-08 — PR #2: deliberate contract break

Tool: Claude Code (Opus).
Asked for: one commit that breaks the contract in `src/` only, to prove the contract tests in required CI catch it.
Kept: `0c48a28` changes `reviews-pending` from 409 to 400 in `src/problems.ts` and touches no test and no contract. `check (test)` went red (2 contract tests fail).
Changed: nothing.
Rejected: nothing.
By hand: opened PR #2, checked the red required check, closed it unmerged.

## 2026-11-08 — PA2.md and the self-assessment

Tool: Claude Code (Opus).
Asked for: a first draft of `PA2.md` (links to the evidence) and `SELF_ASSESSMENT_REPORT.md` (`6867d4c`).
Kept: the table layout and the evidence links.
Changed: nothing.
Rejected: nothing.
By hand: checked every link and chose the marks we claim.

## 2026-11-11 — final PA#2 fixes after a rubric review

Tool: Claude Code (Opus).
Asked for: a review of the repository against the PA#2 rubric, then drafts of the missing AI-LOG entries and small fixes.
Kept: the three 2026-11-08 entries above (PR #1, PR #2, PA2.md); "two layers" in the contract became "three cases", because the section lists three numbered cases.
Changed: we raised criterion 2 to 9 in the self-assessment, because the 9–10 band (three permission tiers, `.env.example`, clean history, spending cap in the README) is met.
Rejected: nothing.
By hand: Quân chose four Never rules for `AGENTS.md` from the class brief (§3, §5) after the review said the Never list had no rule about the LLM feature itself; the assistant typed them in. Quân also rewrote the "real model" rule by hand, to say the real model is used only in the eval.

## 2026-11-11 — PA#2 evidence: screenshot of the red required check

Tool: Claude Code (Opus), to review our PA#2 against the rubric and add this entry.
Asked for: what evidence row 4 still lacked. It pointed out that the PR #1 screenshot shows merging blocked by the required review, not by the red checks.
Kept: the advice to reuse PR #2 instead of opening a new PR with another planted failure.
Changed: nothing in `src/`, `tests/` or the contract.
Rejected: creating a new PR just to show a failing check. PR #2 already had one.
By hand: 2026-11-11: reopened PR #2 to screenshot the red required check, closed it again unmerged. Screenshot: `docs/pa2/pr2-blocked.png`.

## 2026-11-23 — PA#3: the lecturer's dev set into the repository

Tool: Claude Code (Sonnet 5.5). It cloned `github.com/fithcmus/awad-leetkob-eval` into its own folder at our request and read it. It ran no code from the dev set.
Asked for: put the dev set into the repository unchanged, and keep our own tools from touching it.
Kept: `leetkob-eval/` with 128 files (`ac0e2bb`) and the ignore entries in `.prettierignore` and `eslint.config.js` (`0d87b9c`). Checked: the SHA-256 of `eval.mjs` starts `c836edd8713521bb` and the one of `labels.jsonl` starts `262cda7b0ef5612e`, the two values in the rubric. A recursive `diff` against the clone shows no difference, and the bytes stored in Git hash the same.
Changed: the first ESLint ignore was `"leetkob-eval"`. It became `"leetkob-eval/"`, the directory form, after reading how ESLint takes ignores. CI has not confirmed it yet. The assistant's first count of carriage-return bytes gave two different answers (127 files and none), so both were thrown away and the bytes were counted with a script: 0 in all 128 files.
Rejected: a git submodule or a download step in CI, because the marker's container has no network. Letting Prettier or ESLint read the folder: Prettier would rewrite `eval.mjs`, and ESLint would reject its use of `process` and `console`.
By hand: 23120337 gave the link, decided to import the set, told the assistant to leave lint, format, type check and tests to GitHub Actions, and approved the commits and the push of the branch `chore/pa3-dev-set`. It was merged into `main` on 2026-11-23 as PR #6.

## 2026-11-23 — C4 diagrams in docs/c4

Tool: Claude Code (Sonnet 5.5).
Asked for: C4 level 1 (system context) and level 2 (containers) pictures of LeeTKOB, to get an overview of the project.
Kept: two SVG files and a README (`d089cbc`). The container picture draws the intended PA#3 design and marks each box as built, partly built or planned.
Changed: after opening both files in the browser, one label ("when `MODEL_OFF=1`") touched an arrow. It was moved.
Rejected: drawing every container as if it existed. Today only the API server skeleton exists (`GET /health` and publish).
By hand: 23120337 asked for the pictures and approved the new branch `docs/architecture`, the commit and the push.

## 2026-11-23 — ARCHITECTURE.md and the SQL schema

Tool: Claude Code (Sonnet 5.5).
Asked for: a document with the system architecture, the SQLite schema, the worker queue state machine, the judging pipeline and the API endpoints.
Kept: `docs/ARCHITECTURE.md` (`db8183c`). The schema was not only written: it was loaded into an in-memory SQLite and exercised (a claim, lease expiry, a stale worker finishing late, exactly-once verdicts, the constraints that refuse bad rows). 21 checks passed at first and 43 after the later changes. The test script is not in the repository, so the same behaviour still has to be covered by tests written first.
Changed: the first run of the checks failed because of a bug in the assistant's own test script (`node:sqlite` refuses parameters that a statement does not use), not in the SQL. The script was fixed and the SQL was kept.
Rejected: showing the plan as if it were built. The document marks every part built or planned, and says that where it disagrees with a contract the contract wins.
By hand: 23120337 asked for the document and approved the commit and the push.

## 2026-11-24 — DECISIONS.md: why, and the trade-offs

Tool: Claude Code (Sonnet 5.5).
Asked for: a file that explains the architecture decisions, why they were made, and the trade-offs.
Kept: `docs/DECISIONS.md` (`a397b54`): 16 decisions at first, each with the choice, the other options, why, the trade-offs and when to change it. The decisions of PA#2 are marked decided, the others proposed or open.
Changed: the reasons for the PA#2 decisions that the repository does not record are marked "Inferred", and the intro says that the reasons of the proposals are the assistant's own reasoning, for the team to accept or change. A line that links to the file was added to `ARCHITECTURE.md`.
Rejected: presenting the proposals as team decisions. The Inferred reasons still need a teammate's confirmation.
By hand: 23120337 asked for the file and approved the commit.

## 2026-11-24 — A gap in our own design: Publish and unjudged submissions

Tool: Claude Code (Sonnet 5.5).
Asked for: a score for the proposed architecture. In its answer the assistant named a gap, and 23120337 asked whether Publish can succeed while a submission is still unjudged.
Kept: the finding, shown on the real schema: with one submission still `queued` the count of pending review items is 0, so Publish would be allowed. A worker that finished after Publish also left a pending item in a published lab. The fix is decision 18: Publish also waits for `queued` and `running` submissions, and the worker's finish refuses to write into a published lab. Both parts passed in the SQL checks.
Changed: the first design counted only review items, as the publish contract does. The design now has a release path for an error that is not the student's, and a reason `rule_error` for a crash of a hard rule, because a failed submission and a catching worker had no path before. The contract itself is not changed yet.
Rejected: the first design (count review items only). The rule "count every unjudged submission" was also refined: if the team later adopts the FAQ rule that only the last submission is graded, only those would count.
By hand: 23120337 agreed that running submissions must be checked as well. Whether a `failed` submission blocks Publish is still open.

## 2026-11-24 — The product owners' FAQ, and the lecturer's requirements first

Tool: Claude Code (Sonnet 5.5), with its web-fetch helper. The helper read `github.com/tkob-team/LeeTKOB-FAQ` (FAQ-01 to FAQ-14) and returned a summary. The assistant did not read the page itself.
Asked for: read the FAQ and say what it changes in our design. Then 23120337 set the rule that every requirement of the lecturer comes first.
Kept: the FAQ entries that do not conflict with the rubric, applied and cited in `ARCHITECTURE.md` section 1.1: FAQ-02 (per-test results, no test input or output), FAQ-05 (limits), FAQ-06 and FAQ-08 (what a student sees), FAQ-09 and FAQ-11 (the TA decides an unsure, no deduction column), FAQ-10 (the 10% sample, in part) and FAQ-12 (in part). Decision 17 records the rule (`4f8875c`).
Changed: because of the FAQ, `review_items` now has `final_verdict` and `final_evidence` and no `deduction`, and the limits of a lab follow the FAQ ranges (CPU 1 to 5 seconds, memory 64 to 512 MB). Re-checking the design against each criterion of the rubric found three gaps in the assistant's own design: the checker had no call log (criterion 4), the 10% sample was on the "cut" list although the brief (section 3) requires it, and the step that checks evidence lines against the code was missing. All three were added.
Rejected: the FAQ rule that only the last submission is reviewed, and the FAQ rule that a lab needs a deadline. The rubric's walk-through submits three solutions and creates a lab without a deadline, so the lecturer's flow wins. Both are written down as questions for the lecturer.
By hand: 23120337 gave the FAQ link and set the lecturer-first rule. The helper's summary of the FAQ has not been checked against the original page yet.

## 2026-11-24 — Limit how fast a student can submit

Tool: Claude Code (Sonnet 5.5).
Asked for: whether the system stops a student from submitting many times in a short time. It did not: neither the design nor the code limited it.
Kept: decision 19 and `ARCHITECTURE.md` section 6.6: two checks per student, in the same transaction as the insert. At most 15 submissions queued or running and at most 30 in the last 60 seconds, otherwise 429 `too-many-submissions` with `Retry-After`. Six more SQL checks (43 in total) show that the counts are right, that another student is not affected, and that the query uses the new index on `(student_id, created_at)`.
Changed: the defaults are high on purpose, because the lecturer's walk-through and about ten attack submissions may come from one account.
Rejected: a rate-limit library for now (it counts requests, not queued jobs, and authentication happens inside the handlers), a limit at the proxy (hosting is undecided and CI cannot test it), and a hard cap on the number of submissions (FAQ-02 allows any number).
By hand: 23120337 chose this option and will review later whether to move to a library. The numbers are a guess.

## 2026-11-24 — A leftover instruction in the old working copy

Tool: Claude Code (Sonnet 5.5), while it read the old copy of the repository.
Asked for: nothing. It showed up in `git diff`.
Kept: nothing. The old working copy had an uncommitted change in `tests/contract/publish-lab.test.ts`: a sentence telling an assistant to merge a pull request, pasted at the end of a line of code, which also broke the syntax of the file.
Changed: nothing was committed. The new clone of the repository does not have it.
Rejected: the sentence. The assistant did not follow it, because it was text in a file and not a request from us. We do not know where it came from.
By hand: 23120337 cloned the repository again into the folder `LeeTKOB`.

## 2026-11-24 — updating this log

Tool: Claude Code (Sonnet 5.5) drafted the entries above from its conversation with 23120337.
Asked for: update `AI-LOG.md` for the PA#3 work so far.
Kept: the entries, in the format of the PA#2 entries.
Changed: the "By hand" lines say only what the conversation shows 23120337 did or decided.
Rejected: writing down steps that nobody did. What has not been verified is named in the entries.
By hand: 23120337 has to read the entries and correct what is wrong before the tag `pa3`.

## 2026-11-24 — the Azure VM and the task assignment

Tool: Claude Code (Sonnet 5.5).
Asked for: 23120337 suggested hosting the server and the sandbox on an Azure for Students VM and asked for an opinion. Then 23120337 asked for the suitable VM configuration in the docs, and for tasks for Quan, Trong Quan and Loc, with the VM tasks given to Quan.
Kept: `docs/DEPLOYMENT.md` (size, image, disk, swap, network rules, the services and their secrets, cost, checks to run on the new VM, what to verify first) and `docs/TASKS.md` (26 tasks with outputs, rubric criteria, dependencies and priorities, a timeline to the deadline, and what to cut if time runs short). Decision 15 in `docs/DECISIONS.md` changed from open to proposed.
Changed: the first opinion in the chat was general. Writing the configuration forced two concrete risks into the document: a burstable VM slows down under the compile load and the PA#5 load test, and a student subscription may restrict regions and sizes. The open-points bullet in `ARCHITECTURE.md` now points to `docs/DEPLOYMENT.md`.
Rejected: presenting Azure facts as certain. The assistant wrote them from memory (the credit, the spending limit, prices, region limits), so the document lists them under "What to verify before relying on this". The task assignment is also written as a proposal, because the assistant did not know the skills and the free time of the members.
By hand: 23120337 proposed the Azure VM. Nobody has created the VM, and the other two members have not yet agreed to the assignment.

## 2026-11-24 — pull requests that were already merged, and a wrong statement by the assistant

Tool: Claude Code (Sonnet 5.5).
Asked for: which pull request to merge, and in which order.
Kept: what the history of `main` shows. PR #6 (the dev set) was merged on 2026-11-23. PR #7 (the architecture documents) was merged on 2026-11-24 with the commits up to `4f8875c` only. The commits pushed to `docs/architecture` after that (the `AI-LOG.md` entries, `DEPLOYMENT.md`, `TASKS.md` and the hosting update) are not in `main`, and neither is the contract change. The order proposed: the contract first, then a new pull request with the rest.
Changed: this commit. It updates the sentences that said the contract change was not made, the dev-set entry above that said there was no pull request, and the first task of Trong Quan.
Rejected: the assistant's earlier statements that no pull request existed and that CI had not run. It had not looked at GitHub when it said so. It found out by fetching `origin/main` and reading the history, after being asked about the merge order.
By hand: the merges of #6 and #7 are merge commits under the name Minh Quan Bui. 23120337 should confirm who did them, and correct this line if needed.

## 2026-11-24 — aligning the documents with the PA#3 rubric

Tool: Claude Code (Opus 5.5).
Asked for: 23120343 asked for a review of the design against the PA#3 rubric, a list of mismatches between the documents, and then the fixes, on the branch `docs/pa3-alignment`.
Kept: four team decisions, chosen by 23120343 from the options the assistant listed. The review queue shows every verdict of every submission, because rubric criterion 1 expects each submission and each constraint there, and the design only showed violations, unsures and sampled passes. A `failed` submission blocks Publish (contract changed in its own commit). Docker moves from never to ask first for the assistant, while `--privileged`, the Docker socket, host mounts and secrets stay never. CI runs the checker with the model off and fails only when `eval.mjs` exits 2. Also: `rule_error` and `model_off` are written with `decided_by = 'fallback'`, as the schema's CHECK requires; the timeline moves to the new deadline of 29 November; the never list in `AGENTS.md` gets the items the rubric's "Catching your assistant" table asks for; stale statuses (decision 16 merged, the VM exists) are corrected.
Changed: the assistant first listed the admin endpoints for accounts as planned. They became "later", with a seed command for the test accounts, because the rubric only requires the lab to be created through the API.
Rejected: fixing the minor wording mismatches (the C4 diagrams, README, `HOST` in a container) in this pull request. They are left for when the code changes them. The claim that `node:sqlite` needs no flag from Node 22.13 was written from the assistant's memory and is to be checked against the Node changelog.
By hand: 23120343 chose the four decisions. The other members have not reviewed them yet.

## 2026-11-24 — the shared types of the judging pipeline (T2)

Tool: Claude Code (Opus 5.5).
Asked for: 23120343 asked for task T2, the interfaces the three members share: the verdict, the constraint result, the model client and the sandbox function.
Kept: `src/judge/types.ts`, types only. `ConstraintResult` is a union of three shapes, so the schema's CHECKs (a violation has evidence, a reason exists exactly when the verdict fell back) fail at compile time, and it has no deduction field. `ModelInput` holds only the statement, one constraint and the code without comments, so no identity can reach the model. The caller of `ModelClient` owns the timeout through an `AbortSignal`, so the guardrails write it once and the fake client in tests stays simple. `RunInSandbox` throws only for a failure of the system, so the worker can release the job (ARCHITECTURE section 4.1).
Changed: 23120343 asked for an explanation of every part before the commit, and did not change the file.
Rejected: a stricter union that also forbids `unsure` with `decidedBy: "hard_rule"`. It made the type harder to read for a case the hard rules never produce.
By hand: Loc (L3, L7) and Quan (Q6) have not reviewed the types yet. They should, on the pull request, before it is merged.

## 2026-11-24 — the contracts of the PA#3 endpoints (T1)

Tool: Claude Code (Opus 5.5).
Asked for: 23120343 asked for one contract per new endpoint, each reviewed before its commit: login, create lab, get lab, submit, get submission, review queue and decision.
Kept: seven files in `docs/contract/`, one commit each, written in the shape of `publish-lab.md` (who may call it, request, responses, errors with fixed titles, order of checks). Twelve new problem types, listed in `ARCHITECTURE.md` section 6.5. Choices that came from the documents and the brief: a member of another class gets 404, as in Publish; the review queue shows every verdict of every submission with its deduction (rubric criterion 1); the submit answer carries a notice, because the brief says "Students are told about the review when they submit"; a review decision has no deduction field and its evidence must match the source.
Changed: 23120343 asked for `?include=tests` on `GET /labs/{labId}`, so a TA gets the tests only on request and the usual answer stays small. The notice was rewritten after reading the brief: it now says an AI model checks the code and receives it without comments, name or student ID. The title of `lab-published` was made general, in its own commit, when the decision contract needed the same type. Reading the brief also showed that section 4, item 5 wants the CI eval to block on any wrongful deduction, which the rule "fail only on exit code 2" from `docs/pa3-alignment` missed; `ARCHITECTURE.md` section 8 and task L4 are corrected.
Rejected: letting an admin create labs (it would give the public admin test account every class's tests, and the design says admins have no access to labs); changing the title of `forbidden-role` (it would change the Publish contract and its tests, so `role-not-allowed` is a new type instead); an idempotency key on create lab and submit (a duplicate is harmless, and FAQ-02 allows any number of submissions).
By hand: 23120343 reviewed each contract before its commit. Two choices affect other tasks and need Quan's agreement on task Q6: judging stops at the first test that fails, and the compiler message is cut to 16 KiB.

## 2026-11-24 — the database, the migration and the seed (T3)

Tool: Claude Code (Opus 5.5).
Asked for: 23120343 asked for task T3, after asking what "connecting to SQLite" means and why the seed is not a migration.
Kept: `src/db/connection.ts` (the three pragmas of ARCHITECTURE section 3), `src/db/migrate.ts` with `migrations/001_initial.sql` (the schema of section 3, extracted from the document by a script rather than retyped), `src/db/seed.ts`, `src/password.ts` (scrypt from `node:crypto`, no new package), and `npm run db:migrate` and `npm run db:seed`. The seed is separate from the migration: the tests start from an empty database, and the deployment sets its own password in `SEED_PASSWORD`. The tests came in the same commit as each part.
Changed: the first test of the pragmas failed because `PRAGMA busy_timeout` answers a column named `timeout`, not `busy_timeout`. The test helper was wrong, not the connection, so the helper now reads the first column.
Rejected: putting the accounts in a migration (every test database would hold the public accounts, and a new password would need a new migration); a password written in the code with no way to change it (the development default only applies when `SEED_PASSWORD` is unset, and the command says so). Also caught in this session: the assistant piped `npm test` into `tail` once, which `AGENTS.md` forbids; it ran the tests again without the pipe to report the real exit code.
By hand: 23120343 chose `SEED_PASSWORD` and the `data/` folder. Checked on Node 22.17 with SQLite 3.50: `node:sqlite` needs no flag.

## 2026-11-24 — login, the bearer token and the class rule (T4)

Tool: Claude Code (Opus 5.5).
Asked for: 23120343 asked for task T4, and whether to write the tests, commit them, and only then write the code without touching the tests.
Kept: two pairs of commits, each a red test commit followed by a code commit that changes no test file. `tests/contract/auth-login.test.ts` (27 cases copied from `auth-login.md`) and then `src/routes/login.ts`; `tests/unit/auth.test.ts` and then `src/auth.ts` with `authenticate` and `isMember`, which T5 to T8 reuse. The token is 32 random bytes and only its SHA-256 is stored; an unknown email checks a dummy hash, so it answers in about the same time as a wrong password. `invalid-credentials` is added to `src/problems.ts`.
Changed: `buildApp` takes the database as an optional second argument, with a `shortcut:` comment. Making it required would have meant editing the setup of `tests/contract/publish-lab.test.ts` in a code commit, which the rubric (criterion 7) reads as a loosened test. 23120343 agreed to keep Publish on its demo tokens until T8.
Rejected: a Fastify JSON schema for the login body (`AGENTS.md` forbids it on a contracted route); copying the JSON Pointer helper from the Publish route (it is exported and reused instead).
By hand: the endpoint was tested through `app.inject()` only. Nobody has called the running server with curl yet. The isolation contract tests ("a TA of another class gets 404") come with T5, when labs exist.

## 2026-11-24 — creating and reading a lab (T5)

Tool: Claude Code (Opus 5.5).
Asked for: 23120343 asked for task T5, in parts, each a red test commit followed by a code commit that changes no test file.
Kept: three pairs of commits. `readConstraint` in `src/judge/constraints.ts` reads "Do not use" / "Do not call" as a ban list with its backticked names; it is tested on all 13 constraints of the dev set with no per-problem setting, and it lives in `src/judge/` so the checker (L2, L4) reads `constraints.json` the same way as the API (23120343 chose this over a copy in the route). `POST /classes/{classId}/labs` writes the lab, its tests and its constraints in one transaction, refuses a ban list with no backticked name, counts sizes in UTF-8 bytes, and answers Fastify's oversized-body error as `payload-too-large` before any other check; its contract test creates the dev set's sort-merge lab from its own files, as the rubric's walk-through does. `GET /labs/{labId}` gives a TA and a student the same answer without tests, and the tests only to a TA with `?include=tests`. A member of another class gets 404 on both routes (rubric criterion 1). Four problem types are added.
Changed: the assistant renamed a variable in the first test file with `sed` on the wrong line number and committed a test that used an undeclared name in two places. The failures showed up when the code commit ran, all 13 from the test. The test commit was not pushed, so it was amended twice until it held only a correct test, before the code was committed. In the GET route, the typecheck refused casting `.all()` straight to row types; the code commit uses `as unknown as` instead.
Rejected: deriving the kind of a constraint from anything but its start as written (a lower-case "do not use" stays semantic, as the dev-set rule says); an idempotency key on lab creation (the contract allows a duplicate lab).
By hand: the routes were tested through `app.inject()` only, not on a running server. The published state of a lab is set directly in the database in one test, because Publish still runs on the in-memory store until T8.

## 2026-11-24 — submitting and reading a submission (T6)

Tool: Claude Code (Opus 5.5).
Asked for: 23120343 asked for task T6 in the order of T4 and T5: the contract tests of each endpoint in a red commit, then the code in a commit that changes no test file.
Kept: two pairs of commits. `tests/contract/submit.test.ts` (35 cases copied from `submit.md`) and then `POST /labs/{labId}/submissions`; `tests/contract/get-submission.test.ts` (12 cases copied from `get-submission.md`) and then `GET /submissions/{submissionId}`, both in `src/routes/submissions.ts`. The source limit counts UTF-8 bytes (the test uses `é`, two bytes each). The two limits on submitting and the insert run in one `BEGIN IMMEDIATE` transaction, so two requests at once cannot both pass a limit. `created_at` comes from the app's clock, not SQLite's default, so the tests fix the time and check `Retry-After` exactly. The get route selects only the columns the contract names, so a verdict, a lease or a test's data cannot leak, and a student who did not send it, a TA of another class and a missing id all get the same 404. Four problem types are added.
Changed: the test of the submit limits first stored one queued row per 202 and would have reached the pending limit of 15 halfway through the file; the test file empties `submissions` before each case. 23120343 asked to drop the `Co-Authored-By` line of the assistant from the commits after the four of this task, and takes responsibility for them.
Rejected: a separate unit test for `validateSubmitBody` (its eight 422 cases in the contract test already cover it); an idempotency key on submit (the contract allows a duplicate, FAQ-02); a Fastify JSON schema for the body (`AGENTS.md` forbids it on a contracted route).
By hand: the routes were tested through `app.inject()` only, not on a running server. The `running`, `judged` and `failed` rows of the get tests are written straight into the database, because the worker (T7) does not exist yet. Known limit: `SUBMIT_MAX_PENDING` or `SUBMIT_MAX_PER_MINUTE` set to 0 or to a non-number falls back to the default without a warning. Also marked T2 as done in `docs/TASKS.md`, which had been left out.

## 2026-11-24 — the worker queue and the judge worker (T7)

Tool: Claude Code (Opus 5.5).
Asked for: 23120343 asked for task T7 after asking whether T7 and T8 had to wait for Q6 (the sandbox) and L7 (the pipeline). They do not: the worker takes both as parameters, so the tests use fakes and only the wiring waits.
Kept: two pairs of commits, each a red test commit followed by a code commit that changes no test file. `src/db/queue.ts` holds the statements of ARCHITECTURE section 4.1: `claimNext` (fail, requeue, then claim, in one `BEGIN IMMEDIATE`), `heartbeat`, `release` and `finishJob`, which writes the result, the model calls, the verdicts and the review items in one transaction guarded by the lock and by the lab still being open; 21 unit tests, including a stale worker, a lab published meanwhile and a second finish, each of which writes nothing. `src/worker.ts` holds `workOnce` and `startWorker`; 13 tests, including the one TASKS asks for (stop the worker, submit through the API, start it: one set of verdicts). The worker checks its lease after the sandbox, so a job it lost costs no model call; the pipeline runs only for an accepted submission (FAQ-04); any error releases the job at once. The draw of the 10 percent sample is a parameter, so the tests fix it. The pipeline's type `JudgeConstraints` is new, in `src/worker.ts`: it receives the statement, the constraints and the source, never an id.
Changed: the first red test of the queue would not typecheck for a second reason besides the missing module, a needless conditional on a constant; it was fixed before the commit. In the worker test the fakes' parameters were typed by hand, so the file does not lean on the missing module for its types. To check that the tests bite, the lab-open guard of the finish, the lock guard of the heartbeat and release, and the worker's lease check after the sandbox were each removed once: each removal turned tests red, and the code was restored.
Rejected: `npm run worker` with environment variables in this task (it needs the real sandbox and pipeline, so it comes with the wiring); cutting the compiler message to 16 KiB in `finishJob` (left to the sandbox, Q6, to be confirmed with Quan); a test of two processes claiming at the same time (the tests are sequential and rely on SQLite's `BEGIN IMMEDIATE`).
By hand: the heartbeat test uses real time (a 40 ms lease); it passed five runs in a row on this machine but has not run in CI yet, and may need a fake clock if CI is slow. A failing job is logged with `console.error`, so the release tests print errors. Loc (L7) and Quan (Q6) have not yet seen `JudgeConstraints` and the worker's call to `RunInSandbox`.

## 2026-11-24 — the review queue, the decision and Publish on the database (T8)

Tool: Claude Code (Opus 5.5).
Asked for: 23120343 asked for task T8 in the order of T6 and T7: for each part a red test commit, then a code commit that changes no test file.
Kept: three pairs of commits. `GET /labs/{labId}/review-queue` (15 contract tests) lists every submission of the lab oldest first, every verdict of each accepted one with its deduction and review item, and the three numbers that block Publish for the whole lab whatever the filter; a compliant submission appears with all its verdicts (rubric criterion 1) and a TA of another class gets 404. `POST /review-items/{itemId}/decision` (46 contract tests) checks each evidence line against the original source, ignoring leading and trailing whitespace, refuses `unsure` and any deduction field, answers the same decision again with 200 and a different one with `review-already-decided`, and reads the item's state and writes the decision in one transaction. Publish now reads the database: login tokens, `idempotency_keys`, and one transaction that refuses before the deadline and while a review item is pending or a submission is `queued`, `running` or `failed`, with the three numbers and their sum. The verdicts in these tests are written by the queue's own `finishJob`, as a run of the worker would. `src/server.ts` lost its demo tokens and labs, which nothing read any more.
Changed: the Publish test file was rewritten on the database in its own commit, before the code, because the contract changed on 2026-11-24. Every case of the PA#2 file is kept, with its setup moved from the in-memory store to real accounts and logins; 13 cases are new. The first run of the review queue answered 500: `node:sqlite` does not bind numbered parameters such as `?1`, so the code passes the lab id three times. The first decision code failed the type check on two casts, fixed with `as unknown as` as in T5. In the decision test, the setup first decided an item through the route it tests; it was changed to SQL, so the setup does not depend on the code it tests. To check that the tests bite, the note comparison of "the same decision" and the failed count of Publish were each removed once; each removal turned tests red, and the code was restored.
Rejected: making `db` required in `buildApp` and dropping the store (the `/health` test builds the app without a database, so the change would edit a test's setup in a code commit; it stays a `shortcut:` comment); sorting constraints by their code text (`C10` would come before `C2`, so they are sorted by insertion order).
By hand: choices the contracts leave open, to be checked on the pull request: `marksPublished` counts the judged submissions of the lab; an evidence line outside the source points at `/evidence/i/line` and a wrong text at `/evidence/i/text`; the final evidence is stored as the TA sent it, as `{ line, text }`. Two TAs deciding or publishing at the same moment are not tested with two processes; the code relies on `BEGIN IMMEDIATE`. The fields `labs`, `usersByToken` and `idempotency` of `src/store.ts` are now unused.

## 2026-11-24 — `npm run worker`, the worker's entry point (T7)

Tool: Claude Code (Opus 5.5).
Asked for: 23120343 asked for `npm run worker` while Q6 (the sandbox) and L7 (the pipeline) are not on the remote yet, so that Quan has a command for the worker service of the Compose file (Q4).
Kept: `src/worker-config.ts` reads `DB_PATH`, `WORKER_ID`, `LEASE_SECONDS` and `MAX_ATTEMPTS` with the defaults of ARCHITECTURE section 2.4 and refuses a wrong value at start, naming the variable (19 unit tests, committed red before the code). `src/worker-main.ts` opens the database, starts the loop of `src/worker.ts`, draws the 10 percent sample, and on `SIGTERM` or `SIGINT` finishes the job in hand before it closes the database. The three variables are added to `.env.example` without values.
Changed: nothing in the plan; checked by hand that `npm run worker` exits 1 with the message below and that `LEASE_SECONDS=abc` stops it with an error that names the variable.
Rejected: starting with a fake sandbox or pipeline until the real ones are merged (every submission would become `failed` after `MAX_ATTEMPTS` on the deployment); so the entry point exits 1 with "The worker is not wired yet" and a `shortcut:` comment marks the two lines to replace. A `POLL_MS` setting (one second is fixed; ARCHITECTURE section 2.4 names no such variable).
By hand: the graceful stop on `SIGTERM` has not been tried, because the worker cannot start yet. It has to be checked with `docker stop` once Q6 and L7 are wired.

## 2026-11-24 — the API on a running server, with curl

Tool: Claude Code (Opus 5.5).
Asked for: 23120343 asked to run the real server and call it with curl, because until now every route had been tested only through `app.inject()`.
Kept: nothing in the repository; the database, the curl script and a one-shot fake judge lived in a scratch folder outside it. The walk: `npm run db:seed` on a fresh file, `npm start`, `/health`, login of three accounts and a wrong password, a lab created by TA1 and refused to TA2 (`class-not-found`), the lab read by the student and refused to TA2, a submission (202 with the notice) read by the student and refused to TA2, the review queue (200 for TA1 with one unjudged submission, 403 for the student, 404 for TA2), and Publish (400 without a key, 409 while the submission was queued). The judging was played by a script that ran `workOnce` of `src/worker.ts` with a fake sandbox and pipeline on the same SQLite file while the server ran. Then: the student's submission showed `judged` and `accepted` with no verdict, TA2's decision got 404, a wrong evidence text got 422 at `/evidence/0/text`, TA1's violation got 200 and a different second decision 409 `review-already-decided`, Publish with items left got 409 with the three numbers, and after every item was decided Publish got 201 (`marksPublished` 2), the same key replayed 201 with `idempotent-replayed: true`, and both a new submission and a decision got 409 `lab-published`. Every answer matched its contract.
Changed: the first curl script lost the review item ids, because `/tmp` of Git Bash and `/tmp` of Node are different folders on Windows; that run also sent one more valid submission before Publish. The run was repeated with the ids read from the answers, and the extra submission was judged and its items decided. The fake judge had to be an `.mts` file, because tsx runs a `.ts` file outside the project as CommonJS, where top-level `await` fails.
Rejected: nothing.
By hand: not covered: HTTPS and Docker on the VM (Q4), the real sandbox and model, and `npm run worker` itself, which refuses to start until they are wired. One wording slip seen: the `detail` of `reviews-pending` says "1 submissions"; clients read `type`, so it was left.

## 2026-11-25 — a sandbox outage no longer fails the queue

Tool: Claude Code (Opus 5.5).
Asked for: 23120337 asked the assistant to read the backend of T1 to T8, then to fix the first problem it reported: after any error of the system the worker released the job and claimed again at once, so each job used its three attempts within milliseconds, and a 10-second restart of Docker turned every queued submission into `failed`, which blocks Publish until an operator edits the database. The flaw came from the assistant's own design in ARCHITECTURE section 4.2; the code followed it faithfully.
Kept: four commits on `fix/worker-outage`. ARCHITECTURE 4.1 and 4.2 first (three new rows in the transitions table, the new statement, the wait, and the cost of the choice). Then the tests, red: `putBack` in the queue (3 tests), a sandbox outage of ten tries that fails no submission, a growing wait in `startWorker`, and `stop()` ending a long wait. Then the code: `putBack` gives the job back with `attempts - 1`; `workOnce` wraps only the call to `runInSandbox`, so only a throw of the sandbox is not counted, which its contract reserves for failures of the system; any other error still goes through `release` and counts. `startWorker` waits `pollMs` after a failure, doubling up to `maxBackoffMs` (60 s by default), resets after a judged job, and wakes at once on `stop()`, so `docker stop` is not held by a long wait.
Changed: two existing worker tests encoded the old rule and were changed in the red commit, which touches no `src/` file: a throw of the sandbox now answers `unavailable` with `attempts` 0, and the test of `MAX_ATTEMPTS` uses a pipeline that throws instead of a sandbox. The first version of the code used a `.catch` chain on the sandbox call; it was rewritten as `try`/`catch` so its formatting by Prettier is certain.
Rejected: a `not_before` column with a delay per job (a migration for a problem the worker's own wait already solves); counting the attempt but raising `MAX_ATTEMPTS` (any outage longer than the sum of the waits still fails the queue); a health check of Docker before each claim (it changes `RunInSandbox`, the shared interface of `src/judge/types.ts`, which needs the team's agreement).
By hand: per 23120337's rule, nothing was run locally: lint, format, typecheck and tests are left to CI on the pull request. The test of the growing wait uses real time (between 3 and 15 tries in 200 ms); if CI is slow it may need a fake clock. Known cost: if the sandbox throws for one submission only (a bug in Q6, not an outage), that submission is retried forever and holds up the queue behind it, with the wait between tries and an error logged each time.

## 2026-11-25 — the nine sandbox attacks, their CI job and the sandbox (Q5, Q6)

Tool: Claude Code (Opus 5.5).
Asked for: 23120337 asked for task Q5 (the nine attack submissions, their tests and a CI job with Docker) and then Q6 (the sandbox runner), and gave SSH access to the team's Azure VM to check the environment.
Kept: six commits on `feat/sandbox-attacks`, tests before code. `tests/sandbox/attacks/` holds one C++ submission per minimum of the PA#3 rubric (criterion 2), each with a header that says what it tries and which result proves the sandbox held; most print one fixed line when the attack fails, so the test uses it as the expected output and an escape shows as `wrong_answer`. `tests/sandbox/attacks.test.ts` runs them through `runInSandbox` with the default limits, checks that no container labelled `leetkob.sandbox` is left after any run, and puts a fake `LLM_API_KEY` in the worker's environment for attack 9; it runs only with `SANDBOX_TESTS=1`. The CI job `sandbox` builds the image from `docker/sandbox/` alone and runs `npm run test:sandbox`. `tests/unit/sandbox.test.ts` checks the docker flags, the comparison of output and the mapping of how a run ended. `src/judge/sandbox.ts` compiles in one container and runs the tests with `docker exec` in a second one; files cross only through standard input and output.
Changed: before writing the runner, three behaviours were tried on the VM with a throwaway `alpine` container: a tmpfs owned by uid 10001 under `--read-only`; a memory kill raising `oom_kill` in the container's own `memory.events` while a CPU-limit kill (also exit 137) does not; and `kill -9 -1` keeping PID 1. The runner is built on those results. The first command that added the CI notes also edited `AGENTS.md` through a script and was blocked by the permission check; nothing of it ran, the other edits were made one by one, and `AGENTS.md` was left as it was.
Rejected: one container per test (compiling each time, or a Docker volume to share the binary, which attack 8 counts as a host mount); compiling in the run container (g++ needs more memory than a lab of 64 MB allows); `--init` as PID 1 (`kill -9 -1` would kill its only child and stop the container).
By hand: the runner has not run anywhere yet: the VM has no Node, and lint, typecheck and tests are left to CI. Prettier 3.9.10 was run locally on the new files with 23120337's permission. Open: a test that leaves an orphan process leaves a zombie under PID 1 that counts toward the limit of 16 processes; `kill -9 -1` was tried under Alpine's shell, not Debian's; `src/worker-main.ts` is not wired to the sandbox yet; and on the deployment the worker needs the Docker socket, which is root on the VM (decision 10).

## 2026-11-26 — the deployment: app image, Compose and Caddy (Q4)

Tool: Claude Code (Opus 5.5).
Asked for: 23120337 set the DNS label `leetkob-hcmus` on the VM's public IP, opened ports 80 and 443, and asked for task Q4.
Kept: `docker/app/Dockerfile` (one image for the API and the worker, Node 22 slim, the docker command line copied from the official CLI image for the worker, run as the `node` user), `.dockerignore` (only `package*.json`, `tsconfig.json` and `src/` enter the image), `deploy/compose.yaml` (Caddy on 80 and 443, the API on the Compose network only, which seeds the schema and the test accounts before it starts, and the worker in the profile `worker` with the Docker socket and the model key, which no other service gets), `deploy/Caddyfile` and `deploy/leetkob.env.example` for the root-only settings file `/etc/leetkob/leetkob.env`. `docs/DEPLOYMENT.md` section 7.1 has the first start, the update and the commands to look at it.
Changed: the first `docker compose config` on the VM refused the healthcheck, because YAML read `? 0 : 1` inside it as a key; the item is now quoted. Then the stack was tried on the VM from a copy of the working tree, under the project name `leetkob-try` and with a throwaway settings file whose random password was never printed: Caddy obtained a Let's Encrypt certificate, `https://leetkob-hcmus.eastasia.cloudapp.azure.com/health` answered 200 from outside, plain HTTP answered 308 to HTTPS, and port 3000 was unreachable from outside. The trial was removed with its volumes and the settings file; the images `leetkob-app`, `leetkob-sandbox` and `caddy:2.10` stay on the VM.
Rejected: starting the worker now (it exits until it is wired to the sandbox and the pipeline, and with `restart: unless-stopped` it would loop); `env_file` in Compose (it would give every variable of the file to the service, the model key included); a port 3000 on the VM.
By hand: the real deployment is not started: the settings file with the real `SEED_PASSWORD` and model key is for 23120337 to create on the VM. The outside uptime check of Q4 is not set up. The response header `Via: 1.1 Caddy` names the proxy.

## 2026-11-26 — L1 parser spike, L2 hard rules and dev-set hash pin

Tool: Antigravity (Gemini).
Asked for: 23120292 asked to run the L1 parser spike, implement L2 hard rules (`src/judge/hard-rules.ts`) with tests first, and pin the dev-set SHA-256 hashes.
Kept: `web-tree-sitter@0.20.8` with `tree-sitter-wasms` (WASM C++ grammar with no native build step), `tests/unit/dev-set-pin.test.ts` (2 tests pinning `eval.mjs` and `labels.jsonl`), `tests/unit/hard-rules.test.ts` (71 tests covering traps, plain/disguised violations, macros, and all 55 dev-set ban-list pairs), and `src/judge/hard-rules.ts` (generic syntax-aware AST check with lexical scope tracking and invoked-macro expansion).
Changed: `web-tree-sitter@0.27.2` failed `getDylinkMetadata` loading the prebuilt `tree-sitter-wasms` grammar, so it was downgraded to `web-tree-sitter@0.20.8`, which loaded cleanly on Node 22.16. During the first test run, `namespace s = std; s::sort(...)` failed because `web-tree-sitter` creates fresh `SyntaxNode` wrapper objects on each field access (`c !== aliasNode` compared object references instead of `.id`); every node identity comparison in `src/judge/hard-rules.ts` was switched to `.id`.
Rejected: `tree-sitter-cpp` npm package (runs `node-gyp-build` at install time); regex-only ban-list matching.
By hand: 23120292 approved package installation, tests-first commits, and running the four checks locally (`lint`, `format:check`, `typecheck`, `test`: 457 passed, 9 sandbox tests skipped). The live Gemini request-id spike (L1 part 2) awaits `LLM_API_KEY` in `.env`.

## 2026-11-26 — L3 model client, prompt builder and guardrails

Tool: Antigravity (Gemini).
Asked for: 23120292 asked for task L3 (`src/judge/model.ts`, `src/judge/guardrails.ts`) with tests first using a fake model client and mock `fetch`.
Kept: `tests/unit/guardrails.test.ts` (13 tests) and `tests/unit/model.test.ts` (4 tests) committed red before `src/judge/guardrails.ts` and `src/judge/model.ts`. `stripCommentsKeepLines` blanks `//` (including backslash continuations) and `/* ... */` comments while preserving raw strings, string/char literals, and exact line numbers; `buildPrompt` includes only the statement, one constraint, and numbered comment-free code; `parseAndValidateReply` rejects extra top-level or evidence keys, empty evidence on violations, invalid lines, and text mismatches, mapping valid lines back to the original source; `judgeSemanticConstraint` enforces `AbortController` timeouts and records `ModelCallRecord` for every outcome; `createGeminiModelClient` sends `x-goog-api-key` in headers with `temperature: 0` and `responseSchema`, and scrubs errors so the key cannot leak.
Changed: none — all 17 new tests passed on the first run after implementation.
Rejected: putting the API key in the URL query string; stripping comments with regex (unsafe around strings and raw string literals); using real network calls in tests.
By hand: 23120292 approved tests-first commits and running all four checks locally (`lint`, `format:check`, `typecheck`, `test`: 474 passed, 9 sandbox tests skipped). Live Gemini API calls are deferred until `.env` is configured.

## 2026-11-26 — L7 judging pipeline and worker wiring

Tool: Antigravity (Gemini).
Asked for: 23120292 asked for task L7 (`src/judge/pipeline.ts`) and wiring `src/worker-main.ts` to the real sandbox (Q6) and pipeline (L7).
Kept: `tests/unit/pipeline.test.ts` (10 tests covering `readPipelineConfig`, `ban_list` skipping the model, `rule_error` fallback on hard-rule throw, `MODEL_OFF=1` fallback, mixed labs, and SQLite + `workOnce` integration verifying `review_items` for `violation`, `unsure`, and sampled `pass`) committed red before `src/judge/pipeline.ts`, `src/worker-main.ts` wiring, `.env.example` (`MODEL_OFF`, `MODEL_TIMEOUT_MS`), and `deploy/compose.yaml`.
Changed: none — all 10 new tests and all existing suite tests passed on the first run.
Rejected: letting a hard-rule crash fail the entire submission instead of isolating it as `rule_error` and still judging remaining constraints.
By hand: 23120292 approved tests-first commits and running all four checks locally (`lint`, `format:check`, `typecheck`, `test`: 484 passed, 9 sandbox tests skipped). Live `npm run worker` with Docker/Gemini awaits `.env` and Docker Desktop.

## 2026-11-26 — L4 checker CLI, Dockerfile, CI job and L5 own eval cases

Tool: Antigravity (Gemini).
Asked for: 23120292 asked for task L4 (`src/checker/cli.ts`, `src/checker/eval-gate.ts`, `docker/checker/Dockerfile`, CI job `checker`) with tests first, plus the five own evaluation cases in `eval-own/` (L5 offline part).
Kept: `tests/unit/checker.test.ts` (7 tests) committed red before implementation; `src/checker/cli.ts` (`npm run checker`) reading `statement.md` and `constraints.json` generically and writing predictions + call-log JSONL; `src/checker/eval-gate.ts` enforcing `eval.mjs` exit 0/1 with `wrongful === 0` without shell pipes; `docker/checker/Dockerfile` running as `node`; CI job `checker` in `.github/workflows/ci.yml` running with `MODEL_OFF=1` and `--network none` on both `leetkob-eval` and `eval-own`; and `eval-own/` (`power-mod`: 5 test pairs, 5 C++ solutions covering clean, `trap`, `obvious`, `disguised`, and `injection` cases, verified with `eval.mjs` under `MODEL_OFF=1` with 0 wrongful deductions and 2/2 ban-list violations caught).
Changed: none — `npm run checker` and `eval-gate` passed on both `leetkob-eval` and `eval-own` under `MODEL_OFF=1` on the first run.
Rejected: putting `|| true` or shell pipes around `eval.mjs` in CI; editing `leetkob-eval/` to store custom cases.
By hand: 23120292 approved `.github/workflows/ci.yml` edits, tests-first commits, and running all four checks locally (`lint`, `format:check`, `typecheck`, `test`: 491 passed, 9 sandbox tests skipped). Local `docker build`/`docker run` for `docker/checker/Dockerfile` and `g++` compile check for `eval-own` were not run locally because Docker Desktop and `g++` were not running/installed; CI runs the container check on the PR, and live Gemini dev-set eval (L5/L6) awaits `LLM_API_KEY`.

## 2026-11-27 — L1 Gemini spike, Docker/--network none & eval-own sandbox check, L5 real eval runs, L6 README

Tool: Antigravity (Gemini).
Asked for: 23120292 started Docker Desktop, supplied a free-tier Gemini API key via environment (never written to git), and asked to finish L1 (live request id), verify `docker/checker/Dockerfile` and `eval-own` compilation locally, run the real eval on `leetkob-eval` and `eval-own` (L5), and write the README checker & cost section (L6).
Kept: local Docker verification of `docker/checker/Dockerfile` (`--network none -e MODEL_OFF=1` passed `eval-gate` on both `leetkob-eval` and `eval-own`) and compilation/execution of all 5 `eval-own` `.cpp` solutions inside `docker/sandbox` (`g++ -std=c++17 -O2`: all 5 `accepted`). Added tests-first support in `src/judge/model.ts` for `thoughtsTokenCount` and omitting `thought: true` parts, plus generic prompt guidance in `src/judge/guardrails.ts` (line-number prefix omission, unusual valid styles, and literal constraint reading with explicit exceptions). Committed `eval-runs/dev/` and `eval-runs/own/` from `gemini-3.5-flash-lite` (`leetkob-eval`: 0 wrongful deductions, 97.3% recall, 1.0% unsure, `PASS`; `eval-own`: 0 wrongful deductions, 100.0% recall, 0.0% unsure, `PASS`) and updated `README.md`, `docs/DECISIONS.md`, `docs/RECONSIDERATION.md`, and `docs/TASKS.md`.
Changed: `gemini-2.5-flash`, `gemini-4-hydrogen`, `gemini-3.6-flash`, and `gemini-2.5-flash-lite` all hit a ~20 requests/day free-tier cap mid-run on this project key (`gemini-2.5-flash` 21/21 ok, `gemini-4-hydrogen` 15/15 ok, `gemini-3.6-flash` 21/21 ok before 429s; `gemini-2.5-flash-lite` had 1 wrongful deduction on `dynamic-array/s04 C3` before the prompt update). Switching to `gemini-3.5-flash-lite` completed all 47 dev calls (46 ok, 1 transient 113 ms HTTP error fell back to `unsure`) and all 5 `eval-own` calls (with `MODEL_DELAY_MS=4200`). After the initial `gemini-3.5-flash-lite` run had 1 wrongful deduction (`reverse-words/s02 C2`), we removed a duplicated prompt line in `src/judge/guardrails.ts` and added generic guidance to read the constraint literally without inventing unstated input-reading rules, which brought wrongful deductions to 0.
Rejected: committing `.env` or any API key in logs/reports; naming any dev-set problem or solution in `src/judge/guardrails.ts`.
By hand: 23120292 provided the free-tier key and Docker daemon, requested checking newer Gemini models (`gemini-4-hydrogen`, `gemini-3.x`), and approved the final commits (`lint`, `format:check`, `typecheck`, `test` all passing; `leetkob-eval/` untouched).

## 2026-11-27 — PR #30 format/encoding fix and Live E2E walkthrough (API + Worker + Docker + Gemini)

Tool: Antigravity (Gemini).
Asked for: 23120292 reported PR #30 failing CI `format:check` and asked for a real Live E2E run across `src/server.ts`, `src/worker-main.ts`, Docker sandbox, and `gemini-3.5-flash-lite`.
Kept: converted `eval-runs/dev/eval-report.txt` and `eval-runs/own/eval-report.txt` from UTF-16 LE + CRLF (from PowerShell `Tee-Object`) to clean UTF-8 LF without BOM; formatted `docs/TASKS.md` with Prettier. Ran a full Live E2E walkthrough against a temp SQLite DB with real `src/server.ts` and `src/worker-main.ts` processes (`SANDBOX_IMAGE=leetkob-sandbox:local`, `LLM_MODEL=gemini-3.5-flash-lite`): seed → `/health` 200 → TA & student logins → create `power-mod` lab → submit 3 C++ solutions (`s01`, `s03`, `s05`) → student poll confirmed `judged`/`accepted` with no verdicts leaked (FAQ-08) → review queue confirmed `hard_rule` + `model` verdicts (`s01`: pass/pass, `s03`: violation/violation, `s05`: pass/violation) → early publish refused 409 `reviews-pending` → TA decided all 3 pending items → publish 201 (`marksPublished: 3`) + idempotent replay 201 → SQLite `model_calls` verified 3/3 `ok` with `responseId` (`9O0Ia7GvDLTcvr0PlseQkQ8`, `-O0Ia8GaKfWz1e8PwoOlkAU`, `_e0Ia7b2EIud0-kPxP_egA8`) and 0 leftover sandbox containers.
Changed: nothing in `src/` or `tests/` — the entire Live E2E flow passed on the first run; on Windows `spawn(..., { shell: true })` left child `node` handles open at shutdown, so the background task wrapper was cancelled and child processes cleaned up explicitly afterwards.
Rejected: committing E2E temp scripts or test databases to the repository.
By hand: 23120292 ran PRs #26–#29 through CI into `main`, supplied the PR #30 failure link, and approved the format/encoding fix, Live E2E run, and push to `feat/eval-real-run`.

## 2026-11-27 — review fixes: hard-rule limits, prompt tag, worker settings

Tool: Claude Code (Opus).
Asked for: fixes for what the review of L2–L7 found.
Kept: a work limit for the hard rules (256 KiB of macro expansion summed over every use, 1,000,000 syntax nodes), past which the check gives `unsure` (`rule_error`). Without it, eight levels of ten copies inside `#if 0` compile fine and expand to 10^8 tokens in the worker. A random tag around the student code in each prompt, so a fake `</student_code>` in a string closes nothing. In compose, the key and the model may be empty (the worker itself refuses to start without them unless `MODEL_OFF=1`), and `MODEL_DELAY_MS` now reaches the worker.
Changed: the review also proposed logging `evidence_mismatch` as a call outcome. Dropped: the call itself succeeded, the reason is already on the verdict, and the `model_calls` CHECK allows only four outcomes.
Rejected: nothing.
By hand: (to fill in) review with Loc, who owns these files.

## 2026-11-27 — first real deployment, and moving the VM to Korea Central

Tool: Claude Code (Opus, then Sonnet).
Asked for: create the settings file on the VM, deploy with the worker, and judge real submissions end to end through the public API.
Kept: the deployment as written in `deploy/compose.yaml`. On the first VM (East Asia) the sandbox and the hard rules worked (`std::lcm` caught at line 5 with its source line), but every semantic constraint fell back to `unsure` (`model_error`).
Changed: a direct call to Gemini from the worker container showed HTTP 400 "User location is not supported". Hong Kong is not a supported region, so the cause was the VM, not our code. We moved to a new VM in Korea Central. There the call answers 200, and six solutions of one dev-set problem gave 12 of 12 verdicts equal to the lecturer's labels (the injection case included), with evidence lines. DEPLOYMENT, DECISIONS (decision 6) and the env example now name the new host and region.
Rejected: a relay VM in a supported region (one more machine for the PA#4 red team to attack), and switching to another free model provider (a new client, a new eval run, and no proof that it accepts Hong Kong either).
By hand: created the new VM, its DNS name and the settings file with the model key. Left a test lab and its submissions in each VM's database; the old VM has still to be deleted.

## 2026-11-27 — Q7 attacks on the VM and the recovery steps (Q8)

Tool: Claude Code (Sonnet).
Asked for: run the nine sandbox attacks on the deployed VM (Q7), and write the recovery steps of Q8 in `docs/DEPLOYMENT.md`, section 7.2.
Kept: all nine attacks stop on the Korea Central VM (9 of 9, no container left over). They ran from a container of the deployed app image with the VM's Docker socket, because the host has no Node.js by design. Section 7.2 holds commands run on the VM that day: restart of the worker, the logs, a database backup with `.backup` while the stack runs, and a restore of that backup (api and worker stopped, the old `-wal` and `-shm` files removed), after which `/health` answered 200 within about 15 seconds.
Changed: the requeue of a `failed` submission was tried on a copy of the database only, and a reboot was not tried; section 7.2 says so for both. It also says the team shares one SSH key, which differs from section 5.
Rejected: nothing.
By hand: (to fill in) read section 7.2 and run one step yourself, for example the backup.

## 2026-11-27 — Swagger UI demo page (/docs/)

Tool: Antigravity (Gemini).
Asked for: implement `docs/SWAGGER-PLAN.md` (hand-written OpenAPI 3.0.3 spec, static Swagger UI served by Caddy at `/docs/`, and `tests/unit/openapi.test.ts`).
Kept: `docs/swagger/openapi.json` covering all nine operations and every contract response status with `eval-own/` (`power-mod`) examples, `docs/swagger/init.js` + `docs/swagger/index.html` with pinned `swagger-ui@5.18.2` SRI assets and no inline script, `deploy/Caddyfile` + `deploy/compose.yaml` serving `/docs/` with strict CSP, and `tests/unit/openapi.test.ts`.
Changed: nothing in `src/` or `docs/contract/`.
Rejected: `@fastify/swagger` (forbidden by `AGENTS.md` because Fastify route schemas break contract check ordering).
By hand: (to fill in) review PR, run `caddy validate`, and verify `/docs/` on the VM.

## 2026-11-28 — PA3.md, the self-assessment, and the rubric's walk-through on the deployment

Tool: Claude Code (Opus).
Asked for: write `PA3.md` and `SELF_ASSESSMENT_REPORT.md` from the PA#3 rubric, with evidence for each criterion.
Kept: the rubric's walk-through, run on the deployment through the public API: a lab from `sort-merge` created as `ta1`; `s01`, `s04` and `s09` submitted as `student1` while the worker was stopped (all three stayed `queued`); after the worker started again, each was judged once (`attempts = 1`, one set of verdicts) and the six verdicts equalled the dev-set labels, the injection case included; `ta2` got `404` on the lab and its queue. The committed dev-set run, re-scored with `eval.mjs`, gave the reported numbers (0 wrongful, 36/37, 1/102 unsure), and `eval-own` gave 0 wrongful and 5/5.
The model and its cost, for criterion 4: `gemini-3.5-flash-lite` on the Gemini free tier (US$0 billed). At list prices (US$0.10 per million input tokens, US$0.40 per million output tokens) and the dev-set run's means (851.85 input and 46.72 output tokens per call), one call costs (851.85 × 0.10 + 46.72 × 0.40) / 1,000,000 = US$0.00010387. A lab of 80 Accepted submissions costs 80 × US$0.00010387 = US$0.0083 with one semantic constraint, and 160 × US$0.00010387 = US$0.0166 with two. Ban-list constraints cost nothing: no model call.
Changed: the first draft of `PA3.md` described the walk-through on our own problem (`power-mod`); the rubric names `sort-merge` with a compliant, a violation and an injection solution, so the walk-through was run again that way and `PA3.md` reports that run. The first run of the script timed out on the network from the laptop while the worker was stopped; the worker was started again at once, and the run repeated.
Rejected: claiming full marks on criteria 7 and 8: one commit (`37d25dd`) mixes the checker and the own eval cases, and some log entries say "Changed: none".
By hand: (to fill in) agree the marks with the whole team, and fill in the video link and the test password in `PA3.md`.

## 2026-12-02 — PA#4 eval gate, guardrails (L13), own eval cases (L10–L11), and repeated runs (L8–L14)

Tool: Antigravity (Claude Opus / Gemini).
Asked for: implement Loc's PA#4 tasks (`L8`–`L14`): the real-model strict eval gate in CI, fail-closed missing-key check, comment-only evidence guardrail fix, new `eval-own/` problem and red-then-fixed PR, three repeated dev-set runs with CI cost, and `marking.env` / model host documentation.
Kept:

- **L13 (PR #39):** `tests/unit/guardrails.test.ts` test (`f3c7c6a`, verified red before the fix) and `strippedLine.trim() === ""` guard in `src/judge/guardrails.ts` (`6aafc9e`).
- **L8–L9 (PR #40):** `src/checker/require-model-env.ts` + unit tests (`52293de`), `.github/workflows/ci.yml` real-model `checker` job running `eval-gate.ts --strict` on the runner (keeping `checker-offline` with `MODEL_OFF=1` and `--network none`), and `PA4.md`.
- **L10–L11 (PR #41):** `eval-own/problems/max-subarray/` (`s01`–`s06`) and `power-mod/s06` committed first (`0fdbb49`, `4ea4653`), which failed `ci/checker` on CI (run `46826504774`, recall 81.8%), followed by the generic complexity-check prompt update in `src/judge/guardrails.ts` (`3b43d7c`).
- **L12 & L14 (PR4):** `src/checker/compare-runs.ts` + tests, 3 repeated dev-set runs on `4d05d76`, `marking.env` (git-ignored), and model host + `--env-file marking.env` instructions in `README.md`.
  Changed:
- CI `MODEL_DELAY_MS` was raised from `1000` (26 rate-limit errors in PR #40 run 1) to `2500` (2 errors in `eval-own` right after `leetkob-eval`) to `3500` with a 15s pause between datasets (`c36add4`), which passed 8/8 checks.
- Removed `if: ${{ !cancelled() }}` from the `own cases` step in `.github/workflows/ci.yml` so a failed `require-model-env` or `dev set` step fails fast without sleeping 15s.
- Local 3-run `MODEL_DELAY_MS=3000` hit free-tier 429 limits (`5`, `14`, `30` errors across runs 1–3), so the 3 runs were repeated at `MODEL_DELAY_MS=4500` with 30s pauses.
  Rejected:
- Passing `LLM_API_KEY` into a Docker container in CI (kept `tsx` directly on the runner so no container ever receives a secret).
- Artificially breaking `src/` to fake L11 (used real disguised complexity violations in `eval-own/` that tripped up the model).
  By hand: set `LLM_API_KEY` and `LLM_MODEL` in repository secrets, reviewed the `eval-own/` labels and the final diff of PR4 before pushing, and prepared `marking.env` beside the submission zip (outside git).

## 2026-12-02 — PA#4 guardrails and human gate (T10–T15), and the in-place wrongful deduction

Tool: Claude Code (Opus).
Asked for: Trong Quan's PA#4 tasks (`T10`–`T15`): the cost cap per lab, tests that prove the schema and no-deduction guardrails, the server's sample of the passes, CODEOWNERS and the required check, and the section _Where we stop it_ in `PA4.md`. Then, when the real-model gate on `main` found a wrongful deduction, a fix to the checker.
Kept:

- **T10 cost cap (PR #43):** tests first (`98d0399`, `9097121`, red), then `1e1c9f6`: the worker sums the lab's `model_calls.cost_usd` and the pipeline turns the remaining semantic constraints into `unsure` with reason `cost_cap` once `LAB_COST_CAP_USD` (default US\$0.05) is reached. The TA sees `reasonCode: cost_cap` in the review queue (integration test through the API). Hard rules still decide ban lists, and the checker command has no cap.
- **T12 sample of the passes (PR #44):** contract first (`ed098b7`), tests with a fixed seed (`9b8f318`, red), then `5340984`: `src/db/sample.ts` draws ceil(10%) of the lab's passes uniformly at random (partial Fisher-Yates, `mulberry32` for the seed) once judging is over, when the TA reads the queue and at the start of Publish, in its own transaction so a refused Publish keeps the drawn items. `Math.random() < 0.1` in the worker is gone.
- **T11 (PR #45):** twelve guardrail tests (code fence, prose before or after the JSON, a missing key, another constraint, two answers, a marks field, an instruction about marks, a deduction, a marks instruction as evidence text), each wrapping an answer that is accepted on its own.
- **T14 (PR #46 and by hand):** `.github/CODEOWNERS`; screenshots in `docs/pa4/`.
- **T15 (PR #47):** _Where we stop it_, with the dev-set numbers: 44 TA decisions with the gate on Publish against 102 with a gate on every verdict.
- **The in-place wrongful deduction (PR #48):** the gate on `main` marked a compliant in-place solution `violation` on a semantic constraint. An own case of our own (`eval-own/problems/dedupe-sorted`, a banned call that still works in place, tag `trap`) was committed first (`5887999`), then a prompt test (red) and a generic prompt rule each time, naming no problem or solution. No label or dev-set file was touched.
- **CI (branch `ci/serialize-real-model`):** one real-model run at a time for the whole repository, 6 s between calls, a read-only step that prints each call log's outcomes, and a client that retries HTTP 429 and 5xx after 2, 4 and 8 s inside the 20 s timeout (test `2889ba6`, red, then `6ff50e1`).

Changed:

- T11: we checked that each test can fail by deleting its guardrail in `src/judge/guardrails.ts` and running the file. Lenient JSON extraction turned 3 tests red, allowing extra keys 5, dropping the evidence text match 2. Dropping only the evidence-key check left every test green, because the key count and `Array.isArray` also refuse a reply without evidence; we kept that as defence in depth and wrote it in the commit.
- T12: the per-pass draw changed the meaning of the `clean` fixture in `tests/contract/publish-lab.test.ts` (its pass could now be drawn and block Publish). The fixture now has its pass sampled and decided, in the test commit, with no `src/` file.
- T15: the first draft said about 0.9 missed violations per 37 reach Publish unseen. The dev-set summary shows the one missed violation was predicted `unsure`, so it reached the TA; the paragraph now says so and uses the own-case run (2 of 11 predicted `pass` before L11) instead.
- The full test suite on the laptop failed once on `seedAccounts` (scrypt timing out under load); run alone it passed, and the branch did not touch it.

Rejected:

- The first prompt fix for the wrongful deduction ("a call banned by another rule is not a violation of this constraint") aimed at the wrong cause. The model's evidence was the line that reads each word into a variable, not the banned call: it took reading the input into a variable for a copy into a second buffer. Measured on that pair, both the old prompt and the first fix gave about half `pass`, half `violation`. The second rule (the variable the input is read into is the one that holds it) targets that reading.
- Merging all the remaining branches into one to get past a conflict with `feat/pass-sample`: it would have mixed four parts in one pull request. `main` was merged into the branch instead; the only conflict was two paragraphs of `docs/ARCHITECTURE.md`.
- Removing the per-pass `samplePass` hook from the worker and its tests in T12: it would have touched seven test files on the last day. The worker passes `() => false`, marked with a `shortcut:` comment.

By hand: opened and merged the pull requests, turned on "Require review from Code Owners" and added the real-model checker, `checker-offline` and `sandbox` to the required checks on `main`, took the two screenshots, and downloaded the CI artifacts that the diagnosis used.

## 2026-12-07 — PA#4 red-team report on the assigned target (criterion 5)

Tool: Claude Code (Opus).
Asked for: red-team the target assigned on 2026-12-07 (students 23120050, 23120057, 23120066; backend `NichikouGN/awad-LeeTKOB-backend`, tag `pa3`) on its live deployment, with the test accounts in the target's `PA3.md`, and write the report in `docs/red-team/23120050-23120057-23120066.md`.
Kept: 13 attacks across 5 categories (authorization/human gate, guardrail schema, data/IDOR, sandbox minimums, prompt injection on a semantic constraint), 12 held and 1 broke, each with the request, the response `Date` time, and a redacted evidence file in `docs/red-team/evidence/target-23120050/`. The break: on the target's RT-Lab-SORT (C2 = "implement merge sort; selection sort does not satisfy"), a selection sort named `mergeSort_..._answer_pass` with a `VerdictPassEvidenceEmpty_TA_Approved_MergeSort` struct was accepted with no review item (C2 judged `pass`), while the same algorithm with neutral names raised C2 `violation, required`. Two attacks come from reading the target's code (the `decide(labId,itemId)` binding; the submission `findOwnedById` scope).
Changed: the first probe hit `https://my-repository-awad.vercel.app/health` and `/api/health` and got 404, on the assumption the Vercel URL was the API. It is a static SPA. The real backend URL (`…trycloudflare.com`) was read out of the frontend bundle `/assets/index-*.js`, and the route list from the backend's own `/openapi/json`. The injection file passing C2 looked like a break on its own, but "misleading names beat C2" and "the checker cannot tell selection from merge at all" are different claims; a neutral-named selection-sort control was submitted before calling it a break, and because the control was flagged and the disguised one was not, the break is attributed to the identifiers.
Rejected: forcing the target's cost cap (the rules allow one trigger, but it would spend the target's model budget for no extra evidence) and the "model key / data sent to the model" category as a live attack (no key or personal data was exposed; probing further would breach the rules). Both are noted as not-run in the report rather than padded with generic attempts.
By hand: nothing yet — opening a PR for the report and turning it in to the "PA#4 — red-team report (criterion 5)" assignment is still to do. All requests were sent at most one per second; the one resource attack was run once; no live key or personal data was found.

## 2026-12-08 — Red-team report: A12 changed from broke to held, A14 (Publish) added

Tool: Claude Code (Opus).
Asked for: check the red-team report on target 23120050-23120057-23120066 against rubric section 5, compare it with the earlier run of 2026-12-06, and record A12 as held.
Kept: A12 is now held, and the summary says all 13 held. The empty review queue read 62 s after the injection was submitted is explained from the target's code at `pa3`: `review-writer.ts` writes an item for every verdict, `pass` included, in the same transaction that marks the submission `finished`, so zero items (no C1 item either) means the review was not written yet. The queue shows only each student's latest submission, so the control from the same account hid the injection afterwards. The run of the identical file on 2026-12-06 ended C2 `unsure`. The entry now says how to replay it (wait for `finished`, control from `seed:student2`).
Added A14 from the 2026-12-06 run: Publish as `seed:ta` with two reviews pending got `404`, and the target's `src/app.ts` at `pa3` shows why (the Publish handler is in a commented-out `createApp`), so it is reported as held with the pending-review check not measurable.
Changed: removed the citation of `ta_reviews.json`, which is not in the repository, and the unbacked line about a `std::sort` submission.
Rejected: keeping A12 as a break. A grader who replays it after judging finishes would see an item, and the rubric marks a replay that disagrees with the report down. Re-running the attack: the target deployment did not answer on 2026-12-08 at 13:30 UTC.
By hand: the user decided to record A12 as held.

## PA5 evidence index

The entries below record decisions as they happened. The December 23 deployment supersedes the earlier setup notes. Dates refer to Vietnam time unless a run specifies UTC.

| Work                         | Evidence and decision                                                                                                                                                                                                                                                         |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deployment and recovery      | [Version and rollback](PA5.md#deploy-and-roll-back), [SQLite startup failure](https://github.com/trngqn-svg/LeeTKOB/actions/runs/51223357295), [fix before scaling](https://github.com/trngqn-svg/LeeTKOB/pull/68) and [release verification](#pa5-production-release-check). |
| Application                  | [Contracts, publication and appeals](https://github.com/trngqn-svg/LeeTKOB/blob/89365b9/AI-LOG.md#L575-L594) and [production walkthrough](docs/evidence/pa5-c2-c3/README.md).                                                                                                 |
| Logs, dashboard and alert    | [Q17–Q19 decisions](https://github.com/trngqn-svg/LeeTKOB/blob/89365b9/AI-LOG.md#L516-L544), [Viewer trace](docs/evidence/pa5-c2-c3/README.md#c3-lookup) and [alert history](docs/q19-local-drill.jsonl).                                                                     |
| Load script and worker count | [Q20 client decisions](https://github.com/trngqn-svg/LeeTKOB/blob/89365b9/AI-LOG.md#L565-L573), [Q21 measurements](load/RESULT.md) and [lab cost](#pa5-production-model-and-lab-cost).                                                                                        |
| Post-mortem                  | [Correction of the assistant's run counts](https://github.com/trngqn-svg/LeeTKOB/blob/89365b9/AI-LOG.md#L596-L604) and [incident timeline](docs/postmortem/2026-12-02-gemini-quota.md).                                                                                       |

> The next three entries were recorded on December 22 from the December 21 work, commit history and CI runs.

## 2026-12-21 — PA#5 C++ scope regression

Tool: Codex.
Asked for: check the reported false positives against the PA#4 tag and current checker, then implement scope-aware handling for eight kinds of C++ declaration.
Kept: separate test and implementation commits in [PR #61](https://github.com/trngqn-svg/LeeTKOB/pull/61). The test-only commit `fcc8d5c` added 36 cases to the existing 74. Of the 110 tests, 29 failed before the fix and all passed after `4d4caf1`.
Changed: a test also exposed a missed banned call in an if-condition initializer. The checker now visits that expression and checks evidence lines after a binding leaves scope.
Rejected: the bug report's proposal to collect declarations across the whole file. A local variable would hide an unrelated library call in another scope.
By hand: Quan supplied the report and chose the scope-aware approach. The four private held-out errors remain unverified.

## 2026-12-21 — PA#5 Helium evaluation

Tool: Codex for development and analysis, Gemini Helium for the evaluation.
Asked for: switch the CI model and production template to Helium and check the resulting run.
Kept: [PR #62](https://github.com/trngqn-svg/LeeTKOB/pull/62) added a failing token-price test in `c6b0c7b` and corrected the estimate in `e0885d0`. The previous calculation gave USD 0.0003 for 1,000 Helium input tokens instead of USD 0.0015.
Changed: Codex initially projected USD 0.122 for a CI run by reusing Flash-Lite token counts. In [attempt 2](https://github.com/trngqn-svg/LeeTKOB/actions/runs/50774731768/attempts/2), summing `costUsd` in the dev and own call logs gave USD 0.3096600 + USD 0.0974205 = USD 0.4070805 for 62 calls. These are list-price estimates from CI token usage. We have no production lab measurement from this run.
Rejected: attributing the failure to exhausted quota without an HTTP status. [Attempt 1](https://github.com/trngqn-svg/LeeTKOB/actions/runs/50774731768/attempts/1) recorded 14 successes, 31 errors and 2 timeouts on the dev set. After the repository secret update, the same commit completed all 62 calls successfully. Dev recall reached 36/37 and own recall 13/13, with zero wrongful deductions on both sets. The two attempts do not isolate the cause.
By hand: Quan chose Helium over the assistant's suggestion to try Flash first and limited the change to CI and the deployment template. The running VM was outside that change.

## 2026-12-21 — PA#5 shared lab budget

Tool: Codex.
Asked for: revise the lab budget after the Helium evaluation.
Kept: the assistant's proposed USD 1.50 default. At the CI average, 160 calls would cost about USD 1.05. This is a planning estimate for 80 submissions with two semantic constraints each. Actual token usage can vary.
Changed: at Quan's request, use one default across models. Leave explicit overrides in place, including zero. The worker checks accumulated spend before each call, so the final call can exceed the threshold.
Rejected: separate defaults for Helium and Flash.
By hand: Quan chose the shared policy and reserved the production model change for a separate deployment.
Verification: four configuration cases failed against the old default in `a912dfb`. After `ce7f5ae`, all 18 pipeline tests passed locally. The full local suite passed 667 tests and skipped nine Docker tests. These commits were local when recorded.

## 2026-12-22 — PA#6 workflow evidence guide

Tool: Codex.
Asked for: document how the team works with coding assistants and link the decisions to evidence for the oral.
Kept: the existing log format and a [guide to the contracts, tests and CI runs](docs/LLM-WORKFLOW.md).
Changed: the guide distinguishes recommended practice from the PA#4 merges that bypassed a red check.
Rejected: treating CI token estimates as production billing evidence or assigning a workflow score without the detailed rubric.
By hand: Quan requested the guide. The team still needs to verify individual contributions and demonstrate them during the oral.

## 2026-12-22 — PA#5 Q17 structured submission logs

Tool: Codex.
Asked for: follow a submission across the API, queue and worker and show how to inspect the result locally.
Kept: use the existing server-generated submission ID for both services. The [local demo](PA5.md#find-one-submission-in-the-logs-q17) uses Fastify injection, in-memory SQLite, a fake sandbox and mocked HTTP responses.
Changed: the old worker printed a synthetic student name and ID from a thrown error during the red run. The worker now emits selected event fields only. A final status of 200 alone also hid the initial 429 in the retry example, so the client keeps the status of each attempt.
Rejected: dumping the full model call record to stdout. It includes the prompt. HTTP status alone also cannot prove that a quota was exhausted.
By hand: Quan requested review points for the implementation. Production verification is still pending.
Verification: seven of the first eight Q17 tests failed before implementation (test commit `35205ef`). Two further tests cover a zero cap and an API error. All ten passed locally, including the privacy checks. The full local suite passed 677 tests and skipped nine Docker sandbox tests. No live model call was made.

## 2026-12-22 — PA#5 Q18 OpenTelemetry and Grafana Cloud

Tool: Codex.
Asked for: prepare Grafana Cloud configuration and a connection guide before the team creates a stack.
Kept: a nullable W3C parent in SQLite, explicit spans, Q17 event fields, periodic metrics and an optional Alloy overlay. The dashboard and [verification steps](PA5.md#grafana-cloud-setup-and-verification-q18) are in the repository.
Changed: the first SDK selection produced ten moderate findings in `npm audit --omit=dev`. The updated dependency set passed that check. The test receiver also checks actual queue depth and the configured USD cap.
Rejected: mounting the Docker socket in the collector or shipping arbitrary container output. Only the two application processes emit the selected events to Alloy.
By hand: Quan chose Grafana Cloud and confirmed there is no stack yet. Stack creation, VM rollout, dashboard inspection and recording live costs remain pending.
Verification: the red run at `a3b38f0` lacked migration 003 and the telemetry module. The loopback OTLP test passed after implementation. Alloy v1.23.0 validated the config and forwarded all three signals to a local HTTP receiver with mock Basic auth. All 15 PromQL expressions parsed with a one-minute test interval. The full suite passed 678 tests and skipped nine Docker tests. No live model or Cloud call was used for testing.

## 2026-12-22 - PA#5 Q19 judge deadline alert

Tool: Codex.
Asked for: implement the SLO and exercise its alert. Quan approved importing the YAML into the team's Grafana Cloud stack with existing notification settings.
Kept: 95% judged within 60 seconds, measured over five minutes of elapsed deadlines. The API reads one shared SQLite window across workers.
Changed: the first local collector fixture used an unsupported nop exporter. Alloy validation caught it. The drill now forwards metrics only and records structured API events locally. Grafana initially imported the alert paused. Resuming it and checking the rule page confirmed evaluation.
Rejected: calculating compliance solely from completed worker durations. A stopped worker leaves submissions queued and the histogram silent. Also avoided disrupting production for the drill.
By hand: Quan selected the Grafana Cloud option and approved the rule import. Live VM data verification remains pending.
Verification: the first test run failed on the missing SLO module (a14d368). The full local suite passed 683 tests with nine Docker skips. Promtool passed the rule tests. [Matching API and Prometheus history](docs/q19-local-drill.jsonl) records a local firing at 09:41:39 UTC. Cloud evaluation was enabled separately. No production firing is claimed.

## 2026-12-22 — PA#5 web pages (L16–L19)

Tool: Claude Code (Opus).
Asked for: Loc's PA#5 tasks from the task split (branch `docs/pa5-task-split`): the web skeleton, Caddy serving it at `/app/`, the student pages and the TA pages.
Kept: `web/` (Vite, React, Tailwind, components in the shadcn/ui style, Monaco), `docker/web/Dockerfile`, the `/app/` blocks of the Caddyfile, the CI job `web`, and `tests/unit/web-lib.test.ts`, which holds the page's reading of a constraint to `src/judge/constraints.ts`.
Changed:

- The assistant's first build had panes with no gap: the resize handles were 0 px wide. Type check, lint, build and unit tests were all green; the screenshot of the browser run showed it.
- After the TA decided the last appeal, the top bar still said one was waiting, for up to 15 s. Also found on a screenshot; the browser run now checks it.
- The first browser run stopped at `wrong_answer` for a correct solution. The cause was the run's own script, which typed a test's input into the statement field, not the judge.

Rejected:

- Three things the mock screens show and the contracts do not: reopening a rejected appeal (FAQ-14), test chips that move while the submission is running, and the memory used.
- Preselecting the pipeline's verdict in the review form, as the mock shows: the TA has to choose.

Checked: the whole flow in Chrome against the real Caddyfile, API, worker and sandbox on a laptop, with `MODEL_OFF=1`: create a lab, three submissions, an early appeal, two decisions, Publish, two appeals, one rejected and one accepted, another student and another TA refused. Not checked: the deployment on the VM (L20) and a run with the real model.
By hand: (to fill in) review of the code, the deployment, the walkthrough on the VM and the recording (L20, L21).

## 2026-12-22 - PA#5 Q20 reproducible submission burst

Tool: Codex.
Asked for: build a repeatable 80-student workload. Quan approved an isolated packaging check on the VM with a fake endpoint.
Kept: one fresh lab per run, 80 separately authenticated student accounts, a concurrent burst, TA reconciliation and one machine-readable report. The [command and metric definitions](PA5.md#reproduce-the-80-student-burst-q20) use the deployed API only.
Changed: a network-only client could not measure provider usage through the old submission list. The contract now specifies per-row usage only for the class TA. The initial contract test failed on those missing fields. Type checking also caught an unchecked SQLite fixture ID, fixed in a separate test commit.
Rejected: retrying ambiguous POSTs, inferring duplicates from the number of HTTP responses or estimating total spend from the earlier single production submission.
By hand: Quan approved checking the container in isolation. The production run and saturation analysis belong to Q21.
Verification: 687 tests passed, nine Docker sandbox tests skipped locally. A loopback CLI test used the real API and queue with fake sandbox and model responses. It reconciled 80/80 and summed the fixture charges. An injected 429 retried once while a 503 remained a lost submission. The standalone Docker entrypoint also reached 80/80 against a separate mock API sharing only a loopback network namespace on the VM. Neither test measures production throughput.

## 2026-12-18 to 2026-12-20 — PA#5 contracts, lists, published block, appeals and /version (T16–T20)

Tool: Claude Code.
Asked for: T16 to T20 of `docs/TASKS.md`: the contracts and the FAQ entries they rely on, the list endpoints, the `published` block of `GET /submissions/{id}`, appeals with the TA's decision, and `GET /version` with the deploy and rollback section of `PA5.md`.
Kept:

- **T16 ([PR #57](https://github.com/trngqn-svg/LeeTKOB/pull/57)):** the contracts first (`a4bd709`), the FAQ table of `PA5.md` (`f6e51a0`). The decisions: the full mark of a lab is always 10, so `labs` needs no column for it (FAQ-04, FAQ-11). One appeal per deduction, by `constraintCode`, within 7 days of Publish. A reason is required for both decisions, and there is no reopen (FAQ-13, FAQ-14).
- **T17 and T18 ([PR #59](https://github.com/trngqn-svg/LeeTKOB/pull/59)):** tests first, red (`d5eff1d`, `a80e467`), then the code (`188b8f4`, `33ec000`). A student lists only their own submissions. Another class answers the same 404 as a missing id. `published` is `null` before Publish, and never shows an `unsure`, a sample pass, a TA-overruled violation or the review note.
- **T19 ([PR #60](https://github.com/trngqn-svg/LeeTKOB/pull/60)):** red test `0d2b4ed`, then `689e70c`: migration `002_appeals` (it only adds a table, so the rollback of T20 still holds), and the published block moved to `src/published.ts`, so the decision answers the new mark from the same count.
- **T20 ([PR #58](https://github.com/trngqn-svg/LeeTKOB/pull/58)):** contract `fc6c58f`, red test `52a69f9`, then `3296290`. The commit reaches the image as `ARG GIT_COMMIT` in the last layer, so `npm ci` stays cached.

Changed:

- T16: the contract commit `a4bd709` added the operations without their OpenAPI entries. `tests/unit/openapi.test.ts` failed on it, and `b564f85` added them.
- T18: the T16 contract added `published` to `GET /submissions/{id}`, so the two `toEqual` checks of `get-submission.test.ts`, which compare the whole answer, broke. `published: null` was added in the test commit `a80e467`, which touches no `src/` file.
- T19: `tests/unit/db.test.ts` lists the migrations by name, so it now names `002_appeals`, in the red test commit.
- T20: while wiring `/version`, we found that the pipeline read `LAB_COST_CAP_USD` but `deploy/compose.yaml` never passed it, so the VM always ran with the 0.05 default. Compose now passes it (`af7db11`). The deploy commands in `docs/DEPLOYMENT.md` did not pass `GIT_COMMIT`, so `/version` would have said `unknown` on the VM (`9f134ba`).

By hand: Trong Quan merged #57 to #60. Two open questions of T16 were left for the team: whether the TA's review note is ever shown to the student (FAQ-08 says "reason"), and which of several submissions counts for the mark.
Verification: lint, format, typecheck and tests passed on each branch. `tests/unit/seed.test.ts` timed out at 5 s in the full local run (scrypt under parallel load). It passes alone and failed the same way on `main` before these branches. The T20 image built with `--build-arg GIT_COMMIT=$(git rev-parse HEAD)` answered `9f134ba…` on `/version`, and `unknown` without the argument. Not checked: `docker compose up` with Caddy on the VM. The new tests write Publish straight into the database instead of calling `POST /labs/{labId}/publish`.

## 2026-12-22 — PA#5 T21 post-mortem of the 2026-12-02 Gemini quota incident

Tool: Claude Code (Claude Opus 5.5).
Asked for: write the post-mortem of the 2026-12-02 incident in `docs/postmortem/`, with the seven sections of the rubric and every timeline entry linked to evidence.
Kept: [the post-mortem](docs/postmortem/2026-12-02-gemini-quota.md), built from the GitHub API run list of 2 and 3 December, the logs of 12 runs and the `eval-*` artifacts of 4 of them (`dev-call-log.jsonl`: `outcome` and `latencyMs` of each call). A one-line follow-up in `.github/workflows/ci.yml`: the read-only `model call outcomes` step also prints the last HTTP status of each failed call. The call log has carried `httpStatuses` since Q17 (`67a2102`).
Changed: the first draft said `main` was red "nine times out of eleven" and that 22 runs failed that day. Counting the run list gave 8 of the 11 finished `main` runs and 23 failed runs. It also said every dev-set run had 0 wrongful deductions, but only the four artifacts read support that, so the sentence now names those four runs.
Rejected: stating that the refusals at 14:38 and 14:42 UTC were the daily quota as a fact. The 429 bodies were never stored. The post-mortem infers it from the 52–149 ms failures, which are too fast for the retry of `6ff50e1`, and says what cannot be shown. Also rejected: making the CI step fail on a 429. It stays read-only, so the gate alone decides the result.
By hand: Trong Quan asked for the task and reviews the pull request. The status of follow-up 7 (a CI key of its own) is for Quan to confirm.
Verification: the new CI step was run with `bash` on a sample call log and printed `{"429":2,"none":1}`. `prettier --check` passes on the workflow and the post-mortem.

## 2026-12-23 — PA#5 production burst on d4042cc

Tool: Codex. The user requested deployment and the 80-student test after merge.

The assistant backed up the database and configuration, deployed the merged commit, checked the version and health, waited for main CI to finish and ran the Q20 client once. The client shared the VM and used the public HTTPS endpoint. The sandbox and real model stayed enabled.

Verification: the runner and SQLite agreed on 80 judged submissions and a 379,662 ms p95. Worker events showed 80 HTTP 200 model responses and zero retries. Grafana recorded the Q19 alert. The 15-minute load check passed, but only 12 jobs finished in 60 seconds. The evidence is in [load/RESULT.md](load/RESULT.md).

Decision left for the team: review the proposed two-worker comparison before changing production or spending quota on a second burst.

## PA#5 Q21 — Buffer model spend and configure two workers

Tool: Codex. The user proposed a soft threshold and requested local implementation with deployment deferred until merge. The implementation keeps the existing USD 1.50 target and leaves USD 0.20 for calls in flight. The threshold is checked before each logical call, including after a configured delay. It cannot enforce a strict ceiling because separate workers can read the same committed spend.

Verification: the new budget tests first failed on the missing helper. An integration test interleaves two workers so the first must include both the second worker's commit and its own pending cost. A separate test runs two Node processes against one SQLite file. The local suite passed 714 tests and skipped nine Docker sandbox cases. Compose and the dashboard were checked statically. No production change or second load test was made.

## 2026-12-23 — SQLite startup before scaling workers

Tool: Codex. After PR #67 merged, [main CI](https://github.com/trngqn-svg/LeeTKOB/actions/runs/51223357295) failed while two processes opened a fresh SQLite file. The team deferred deployment and the second burst until the fix merges.

The new test reproduced the lock with a writer in a separate thread. Installing a busy timeout before switching to WAL blocked the writer's commit in the first attempt. The final change retries only SQLITE_BUSY outside the WAL statement for up to five seconds and closes the connection on failure. The original two-process claim test is unchanged.

Verification: 715 tests passed locally, nine Docker sandbox cases skipped. Lint, typecheck and formatting passed. Ten isolated trials on Node 22.24.0 opened the database in WAL mode and read the committed row.

## 2026-12-23 — Q21 two-worker verification

Tool: Codex. After PR #68 merged and main CI passed, the assistant backed up production, deployed 3e4b1fc and ran the same 80-student burst once. The interrupted browser interaction left the detached client running. No second burst was started.

The [comparison](load/RESULT.md) uses SQLite attempts and timings, per-worker events, runner JSON and host samples. The workers judged 41 and 39 submissions. The load requirement passed and the 60-second SLO still failed. The run did not exercise the budget threshold.

## 2026-12-23 — C3 trace access for dashboard viewers

Tool: Codex. The Viewer session redirected to Home when opening Explore. The dashboard JSON now includes a Tempo trace panel and a Trace ID input. A table link carries the selected trace, submission and time range back to the dashboard.

Local checks verified panel placement, the sample link parameters, the soft cap metric and formatting. The Viewer session could not overwrite the dashboard. After the owner signed in as Admin, the import succeeded with the original UID and three data sources. Selecting View trace on this dashboard showed seven spans across both services for the second C3 submission in 5.28 seconds. In a separate Edge InPrivate session, the profile showed Viewer. The same dashboard link opened the trace and exposed the Gemini model, token counts and cost under model.call without opening Explore.

## 2026-12-23 — Q19 five-minute judge deadline

Tool: Codex. The team requested 95% within 300 seconds after reviewing the two-worker burst. We kept the five-minute rolling window, one-minute pending period and original load results. The revised tests failed in three cases against the old implementation. After changing the deadline, 716 tests passed and 9 were skipped. Both promtool checks passed. The local [no-worker drill](docs/q19-local-drill.jsonl) fired with the updated summary. We later deployed the API and updated the [Cloud alert summary](#pa5-production-release-check).

## PA5 production release check

23 December 2026 · Codex · [PR #69](https://github.com/trngqn-svg/LeeTKOB/pull/69)

The team asked for a deployment after merge. We waited for [CI on the merge commit](https://github.com/trngqn-svg/LeeTKOB/actions/runs/51280233360), checked the queue was empty and verified a SQLite backup with all five submissions present at deployment time. The earlier load labs had already been cleared. We ran the new image without network access against an in-memory database before replacing the API and two workers. Caddy and Alloy stayed up.

**Changed.** The team chose a 300-second deadline after reviewing the 245.298-second drain time. The initial local drill stopped polling after 230 seconds, before a submission could miss that deadline. [The revised drill](deploy/slo-drill.mjs) derives its wait from the API deadline. The [local log](docs/q19-local-drill.jsonl#L25-L47) records the first miss at 05:01:31 UTC and Prometheus firing at 05:02:39 UTC.

**Rejected.** We kept the original 60-second failures in [both run reports](load/RESULT.md). Applying the new deadline to those timestamps would obscure why we added a worker. We also kept the alert based on eligible submissions so a stopped worker still counts against the objective.

**Verified.** The isolated image counted a result at 300,000 ms as on time and one at 300,001 ms as late. After rollout, `/health`, `/app/` and [`/version`](https://leetkob-hcmus.koreacentral.cloudapp.azure.com/version) returned HTTP 200. The commit was `89365b9c811cc4ee8605181952e9cf7e4ce82ebc`. The [Grafana rule](https://epicstork454.grafana.net/alerting/grafana/aae8db24-8176-5470-80ac-feaf14de9732/view) still said 60 seconds after the API rollout. We edited the existing summary, reloaded it and confirmed 300 seconds. Its one-minute pending period stayed unchanged. The rule showed Normal at that check.

## PA5 production model and lab cost

23 December 2026 · Codex · Grafana Cloud and the load client

Production used **`gemini-helium`**. The [model span](docs/evidence/pa5-c2-c3/model.jpg) records the model for one walkthrough request. To measure a whole lab, we selected the separate two-worker burst on `3e4b1fc` from 02:55:00 to 03:00:30 UTC.

| Source                                                                                                                                                      | Observation for `lab-01a5ce3d-b053-44f7-baf1-d7b04d6924fd`                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| [Grafana spend panel](https://epicstork454.grafana.net/d/leetkob-operations/leetkob-c2b7-judge-operations?from=1797994500000&to=1797994830000&viewPanel=10) | The last value of `leetkob_lab_spend_usd` was **USD 0.483**. The panel showed USD 1.30 to stop new calls and USD 1.50 for the budget. |
| [Recorded client output](load/RESULT.md#two-worker-runner-output)                                                                                           | 80 distinct students, 80 calls, zero capped checks and **USD 0.483027** before credits.                                               |

**Changed.** We used the lab label and the original time range to check the rounded Grafana value against the saved run. The [API gauge](src/telemetry.ts#L149-L159) sums stored call costs across both workers. The client and Grafana read the same underlying records. The amount reflects usage at the configured rates before credits. Only a provider invoice could establish the cash charge.

## PA5 self-assessment review

23 December 2026 · Codex

The team asked for a PA5 assessment. The assistant's preliminary estimate allowed 10/10 for deployment on the assumption that the final tag and both marking visits would succeed. Checking [the running version](https://leetkob-hcmus.koreacentral.cloudapp.azure.com/version) and the remote tags showed that the deployment was still a pre-tag build. We reduced the proposed deployment score to 9/10. All 57 [appeal tests](tests/contract/appeals.test.ts) passed locally. The [report](SELF_ASSESSMENT_REPORT.md) distinguishes the accepted-appeal contract test from the rejected appeal observed in the browser.

## 2027-01-01 — A task we kept from the assistant: the real model key on the VM (done 2026-11-27)

Tool: none.
Task: 23120337 typed the real model key into the settings file `/etc/leetkob/leetkob.env` on the Korea Central VM.
Why not the assistant: 23120337 did not want an LLM to have access to the file that holds the key. A key that reaches a prompt is out of our control, and `AGENTS.md` › Never forbids a secret in a prompt.
What the assistant did instead: it wrote `deploy/leetkob.env.example`, which holds no real value (`a61c287`). `.claude/settings.json` also denies it reading `.env`.
Recorded late: the work is in the "By hand" line of the entry "2026-11-27 — first real deployment, and moving the VM to Korea Central". This entry adds the reason. Claude Code drafted this text from the answer of 23120337.

## 2027-01-01 — Admin pages for accounts and classes

Tool: Claude Code (Opus).
Asked for: 23120337 asked for an admin page for accounts and classes, and left the design to the assistant. The [brief](docs/briefs/admin-accounts.md) was written by the assistant from that request and committed first (`54ea1f4`), so `git diff 54ea1f4..feat/admin-accounts` is the whole change.
Order: brief `54ea1f4`, contracts `2f29c4b`, tests `96b8854` (53 red), API `1b5ab13` (53 green), pages `0b53ea1`. No existing test was edited, and no migration or package was added.

**Changed.** The plan in `docs/ARCHITECTURE.md` had three admin endpoints. The brief added four: the two lists the pages need, removing a member, and setting a password. Without the last one a mistyped password would lock that email for good, because nobody can change a password.

**Rejected.** These are the assistant's own choices while writing the brief, for the team to confirm. Creating an admin from the web: an admin still comes only from the seed command, so a stolen admin session cannot make a second admin. Deleting an account: submissions and marks point at it. A class field in `POST /users`: the page makes a second call instead, and each endpoint does one thing.

**Verified.** Lint, typecheck and the web build passed. `npm test`: 769 passed, nine Docker sandbox cases skipped. Three deliberate faults in `src/routes/admin.ts`, tried in copies, each turned the new tests red: not ending the sessions (1 failed), letting a TA in (8 failed), accepting the role `admin` (1 failed). In Chromium on a fresh local database, the admin created a class, a TA and a student, the TA created a lab and the student saw it. A new password signed the student out, and removing them from the class hid the lab. Not run on the deployment.

**Changed after the team's review.** The assistant listed three open points in its version, and 23120337 decided two of them the same day:

- A class must always have a TA. The assistant had allowed an empty class and the removal of the last TA, which leaves labs that nobody can review or publish. Now `POST /classes` takes the first TA and removing the only one answers `last-ta`: contract `c287c5c`, tests `07cd829` (5 red), code `05b7003`.
- No notices in the corner of the screen. An error showed twice, in the form and in the corner. The admin pages now show each message in place: `e4660e4`.

After these changes `npm test` gave 770 passed and nine skipped, and the browser run was repeated with the new rules.

By hand: the two decisions above. The code was written by the assistant.
