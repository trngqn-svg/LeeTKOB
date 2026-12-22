# PA#5 — Final build, running and observed

This file grows until the hand-in (task H1 in `docs/TASKS.md`): the public URL and
`/version`, deploy and rollback, the SLO, the load test and the recording are added by
their tasks.

## Deploy and roll back

The deployment is one VM in Azure Korea Central running `deploy/compose.yaml` (Caddy, the
API, the judge worker, the SQLite file on the `data` volume). The full runbook is
[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md), sections 7.1 and 7.2. The student and TA pages are
at [`/app/`](https://leetkob-hcmus.koreacentral.cloudapp.azure.com/app/), inside the Caddy
image ([`docker/web/Dockerfile`](docker/web/Dockerfile)).

**Which build is running.** `GET /version` answers the commit the image was built from
([`get-version.md`](docs/contract/get-version.md)):

```bash
curl -s https://leetkob-hcmus.koreacentral.cloudapp.azure.com/version
# {"commit":"<full hash>"}   compare with: git rev-parse pa5
```

**Deploy, one command,** from the clone of the repository on the VM:

```bash
git fetch --tags && git checkout pa5 && sudo GIT_COMMIT="$(git rev-parse HEAD)" docker compose --env-file /etc/leetkob/leetkob.env --file deploy/compose.yaml --profile worker up --detach --build
```

It rebuilds the app image with the commit inside and the web image, restarts the API, the
worker and Caddy, and
keeps the `data` volume. The API applies new migrations when it starts. Rebuild the
sandbox image first (`sudo docker build --tag leetkob-sandbox docker/sandbox`) only when
`docker/sandbox/` changed.

**Where each environment's configuration lives.** Nothing secret is in git.

| Environment | Configuration                                                                                                                                                                            | Secrets                                         |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| The VM      | `/etc/leetkob/leetkob.env`, root-only (mode 600). Its keys are listed in [`deploy/leetkob.env.example`](deploy/leetkob.env.example); Compose passes each service only the ones it names. | The model key and `SEED_PASSWORD`, in that file |
| CI          | `.github/workflows/`; the real-model `checker` job reads the repository secrets.                                                                                                         | `LLM_API_KEY`, `LLM_MODEL` (repository secrets) |
| A laptop    | `.env`, copied from [`.env.example`](.env.example), git-ignored.                                                                                                                         | Your own key, if any (`MODEL_OFF=1` needs none) |

`LAB_COST_CAP_USD` (the model spend per lab, default 0.05) is set in the VM's file and
reaches the worker through `deploy/compose.yaml`.

**Roll back to the previous release.** Take a backup of the database first
(`docs/DEPLOYMENT.md`, section 7.2, step 7), then run the deploy command with the
previous tag or commit instead of `pa5`, for example `pa4`:

```bash
git checkout pa4 && sudo GIT_COMMIT="$(git rev-parse HEAD)" docker compose --env-file /etc/leetkob/leetkob.env --file deploy/compose.yaml --profile worker up --detach --build
```

`/version` then answers the old commit. The database stays: migrations only add tables
and columns, and older code ignores the ones it does not know, so it runs on the newer
file. If a release ever changes or drops a column, the rollback is the backup restored
with the old commit (section 7.2, step 7).

## The web pages

The pages in `web/` call only the endpoints of `docs/contract/`. Every refusal shows the
contract's error name, so each step below can be checked on the screen.

| Step                             | Where                             | What it shows                                                                                                                               |
| -------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| A TA creates a lab               | `/app/`, **Tạo lab**              | How each constraint will be read (ban list with its names, or semantic) while the TA types.                                                 |
| A student submits                | `/app/labs/{labId}`               | Queued, running and the result, polled every 1.5 s, no reload. Before Publish an appeal gets `lab-not-published`.                           |
| The TA reviews                   | `/app/labs/{labId}/review`        | The evidence lines in the code. No verdict is preselected: the TA chooses. Publish is disabled, with the reason, while something blocks it. |
| The student reads and appeals    | `/app/submissions/{submissionId}` | The mark, each deduction with its evidence, one appeal per deduction. A second one gets `appeal-exists`.                                    |
| The TA decides an appeal         | `/app/labs/{labId}/appeals`       | A reason is required for both decisions. The student sees who, when and why, and the new mark.                                              |
| Another student opens the result | `/app/submissions/{submissionId}` | `submission-not-found`, for reading and for appealing.                                                                                      |

The labs list shows the mark of the student's **newest** submission, because no contract says
which one counts for the lab.

## The FAQ entries we rely on

Where the brief is silent, the deployment follows the product owners' FAQ,
[`tkob-team/LeeTKOB-FAQ`, `FAQ.md`](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md)
(entries dated 2026-10-25). Each line names the contract that applies it.

| Entry                                                                      | What it says                                                                                                                                                                                                                                         | What we built                                                                                                                                                                                                                                                                                                              |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [FAQ-04](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-04) | An Accepted submission starts at 10; any other gets 0 and its constraints are not checked.                                                                                                                                                           | `published.baseMark` is 10 or 0, and a submission that is not Accepted has no deductions ([`get-submission.md`](docs/contract/get-submission.md)). The optional manual mark is not built.                                                                                                                                  |
| [FAQ-06](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-06) | The student sees every constraint and its deduction, on a scale of 10, from the day the lab opens.                                                                                                                                                   | Already in PA#3 ([`get-lab.md`](docs/contract/get-lab.md)).                                                                                                                                                                                                                                                                |
| [FAQ-08](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-08) | Before Publish, only test results. After Publish, each deduction of the student's own submission with its evidence.                                                                                                                                  | `published` is `null` before Publish, then lists each deduction with the constraint, the points and the evidence lines. No `unsure` and no sample flag ever ([`get-submission.md`](docs/contract/get-submission.md)).                                                                                                      |
| [FAQ-11](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-11) | Mark = 10 minus the deductions, at least 0. A constraint is deducted once per submission.                                                                                                                                                            | `published.mark`. The full mark of a lab is always 10, so `labs` needs no column for it.                                                                                                                                                                                                                                   |
| [FAQ-13](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-13) | A student appeals each deduction of their own submission, after Publish, within 7 days, with a reason. The TA accepts (the deduction goes, the mark changes) or rejects, with a reason either way. Test results and manual marks cannot be appealed. | [`create-appeal.md`](docs/contract/create-appeal.md): refused before Publish (`lab-not-published`), after 7 days (`appeal-window-closed`), on another student's submission (`submission-not-found`). [`appeal-decision.md`](docs/contract/appeal-decision.md): a reason is required for both decisions, with who and when. |
| [FAQ-14](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-14) | A rejected appeal cannot be reopened by the student: one appeal per deduction. Later fixes are the TA's (FAQ-12), further review is with the lecturer.                                                                                               | **No reopen.** A second appeal on the same deduction gets `appeal-exists`; a decided appeal cannot be changed (`appeal-already-decided`). Step 5 of the walkthrough therefore ends with the rejection and its reason.                                                                                                      |
