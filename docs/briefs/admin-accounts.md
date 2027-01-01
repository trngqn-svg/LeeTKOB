# Brief: the admin manages accounts and classes

Written and committed on 2027-01-01, before any contract, test or code of this change. The commit that adds this file is the handoff: `git diff <that commit>..<branch>` is everything the assistant did.

**Requested by:** 23120337. The request was one sentence: add an admin page for accounts and classes, keep it simple, and decide how it should fit the requirements. **Written by:** Claude Code, from that request and the repository. **Given to:** Claude Code.

## Goal

An admin signs in at `/app/` and can set up a class without the seed command: create the class, create a TA and students, and put them in it. They then sign in and work as the seeded accounts do.

Today `docs/contract/get-lab.md` and `docs/ARCHITECTURE.md` (6.4) say that an admin manages accounts and classes, but the admin page is a sentence saying there is no page, and the three endpoints in `ARCHITECTURE.md` 6.2 are marked "later".

## What to build

| Admin action                         | Endpoint                                     |
| ------------------------------------ | -------------------------------------------- |
| See every account and its classes    | `GET /users`                                 |
| Create a TA or a student             | `POST /users`                                |
| Set a new password for an account    | `PUT /users/{userId}/password`               |
| See every class, empty ones included | `GET /classes`                               |
| Create a class                       | `POST /classes`                              |
| Put a TA or a student in a class     | `PUT /classes/{classId}/members/{userId}`    |
| Take them out again                  | `DELETE /classes/{classId}/members/{userId}` |

Two pages for the admin under `/app/`: accounts, and classes with their members. The new password is in scope because nobody can change a password today, so a typing mistake would make that email unusable for good.

## Constraints

Behaviour:

- Only the role `admin` may call these endpoints. A TA or a student gets `role-not-allowed` (403), and the server checks it on every request.
- An admin still has no access to labs, submissions, verdicts or marks. None of those endpoints changes.
- No endpoint creates an admin, changes an admin's password or puts an admin in a class. An admin account comes only from the seed command on the server.
- A password is stored only as its scrypt hash. It is never in an answer, a log line or a URL.
- Setting a password signs that account out everywhere.
- Nothing is deleted except a class membership. Submissions, verdicts and marks stay when a student leaves a class.
- Every error is problem+json, with the repository's order of checks. No Fastify schema on a route.

Files the assistant may touch:

- `docs/contract/` (new files only), `docs/swagger/openapi.json`, `docs/ARCHITECTURE.md`, `docs/briefs/`, `README.md`, `AI-LOG.md`
- `src/routes/admin.ts` (new), `src/app.ts` (register it), `src/problems.ts` (new types only)
- `web/src/` for the admin pages, the API client, the types, the routes and the top bar, and the proxy list in `web/vite.config.js`
- One new test file, `tests/contract/admin-accounts.test.ts`

Files it must not touch:

- Every existing file in `tests/`. They must pass as they are.
- `src/db/migrations/`: the tables are already there, so no migration is needed. If one turns out to be needed, stop and ask.
- `src/judge/`, `src/worker*.ts`, `src/checker/`, `leetkob-eval/`, `eval-own/`, `eval-runs/`, `.github/`, `deploy/`
- `package.json` and both lockfiles: no new package.

Order of commits: this brief, the contracts, the tests (red), the code that turns them green, the pages, the log. Once the tests are committed, the code commits do not edit them. A wrong test is fixed in a commit of its own that says why.

Out of scope: deleting or disabling an account, changing an email or a role, renaming or deleting a class, importing a list, and users changing their own password.

## Done when

1. `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` and `npm --prefix web run build` all exit with 0.
2. The new tests were red before the code. They cover each endpoint's success, each error in its contract, a TA and a student refused on all seven, and that an admin account cannot be created or changed.
3. `git diff --stat <this commit>..HEAD -- tests/` shows one new file and no edited one.
4. In a browser, on a fresh database: the admin creates a class, a TA and a student and puts both in the class. The TA signs in and creates a lab there, and the student signs in and sees it.
5. `AI-LOG.md` has an entry with what was changed and rejected.

## Left to the team

A person decides these, not the assistant: whether an admin may be created from the web (this brief says no), the merge, and the deployment.
