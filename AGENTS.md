# LeeTKOB — rules for coding assistants

Constraint review for C++ lab submissions: hard rules, then the model, then a TA
review queue, then Publish. Read `docs/contract/` before touching an endpoint.

## Stack

- Node 22.13 or later (`node:sqlite` needs no flag from there), TypeScript (strict, run by `tsx`, no build step), Fastify 5.
- Tests: Vitest with `app.inject()`. Lint: ESLint 9 + typescript-eslint. Format: Prettier.
- Storage: PA#3 moves from the in-memory store (`src/store.ts`) to SQLite. The design is `docs/ARCHITECTURE.md`.

## Commands (the same ones CI runs)

| Check        | Command                      |
| ------------ | ---------------------------- |
| Lint         | `npm run lint`               |
| Format check | `npm run format:check`       |
| Type check   | `npm run typecheck`          |
| Tests        | `npm test`                   |
| Fix format   | `npm run format`             |
| Run server   | `npm start`                  |
| Web build    | `npm --prefix web run build` |

## Conventions

- Every error is `application/problem+json` (RFC 9457), sent through `sendProblem` in
  `src/problems.ts`. Clients branch on `type`.
- An endpoint's behaviour is defined by `docs/contract/<endpoint>.md`. To change the
  behaviour, change the contract first, in its own commit, then the code and the tests.
- Contract tests copy expected statuses and titles from the contract. Never import them from `src/`.
- Work on a branch and open a PR. `main` is protected.
- When you create a file, add it to the tree in `README.md`, section "Folder structure", in the same commit, with one line on what it is for. Do the same when you move, rename or delete a file. A new file inside a folder the tree lists only as a folder (such as `docs/contract/`) needs no line of its own, unless its purpose differs from the folder's.

## Never

- Never put a secret in the repo, in a prompt, or in the sandbox. That covers its
  environment variables too. The model API key lives only in `.env` (git-ignored) and in CI secrets.
- Never call a real model in unit or contract tests. Use a fake answer instead, just use real AI model when eval.
- Never let the model decide a deduction. The TA sets it. The model only returns
  `pass / violation / unsure` with evidence lines (brief §3).
- Never send student names, IDs or code comments to the model (brief §3).
- Never add a way to publish while reviews are pending (brief §3, `docs/contract/publish-lab.md`).
- Never run submitted code outside the sandbox (brief §5).
- Never give the sandbox's `docker run` the Docker socket (`-v /var/run/docker.sock`),
  `--privileged`, a host mount, `--env-file`, or the model key in `-e` (brief §5, PA#3 rubric).
- Never write a memory-limit test that does not read back the memory it allocates. The
  compiler removes an allocation that is never read, and the test then passes for nothing.
- Never edit a test, the eval data, or a label to make a check pass. If a test is
  wrong, say why in the PR and fix it in a commit that touches no `src/` file.
- Never edit `leetkob-eval/` (`eval.mjs`, `labels.jsonl`, the dev `.cpp` files). It is
  byte for byte the published set, and a changed file scores 0 on the checker criterion.
- Never name a dev-set problem or solution (such as `sort-merge/s05`) or quote dev-set
  code in a prompt or a hard rule. Rules are generic: they read the constraint text.
- Never pipe a check into `tail`/`head`/`grep`, and never add `|| true` or
  `continue-on-error`, in CI or when reporting a result. A pipe returns the last
  command's exit code, so the check can no longer fail.
  (Why: AI-LOG 2026-11-08 — a red `format:check` was reported as green.)
- Never use `undefined` to mean "omit this" in a test helper with defaults. The
  destructuring default silently replaces it. Use `null`.
  (Why: AI-LOG 2026-11-08 — the "no body" test was sending a body.)
- Never open the SQLite file except through `openDatabase` (`src/db/connection.ts`), and
  never replace its retry around `PRAGMA journal_mode = WAL` with a `busy_timeout` set
  first. Waiting inside the switch to WAL can block the other process's `COMMIT`.
  (Why: AI-LOG 2026-12-23 — with two processes on a fresh file, CI on `main` failed with
  "database is locked".)
- Never add a Fastify JSON schema to a contracted route. Fastify validates before the
  handler, which would answer 422 before 401 and break the contract's order of checks.
- Never push to `main`, force-push, or rewrite published history.
