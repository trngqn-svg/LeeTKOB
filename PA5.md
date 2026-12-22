# PA#5 — Final build, running and observed

This file grows until the hand-in (task H1 in `docs/TASKS.md`): the public URL and
`/version`, deploy and rollback, the SLO, the load test and the recording are added by
their tasks.

## Deploy and roll back

The deployment is one VM in Azure Korea Central running `deploy/compose.yaml` (Caddy, the
API, the judge worker, the SQLite file on the `data` volume). The full runbook is
[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md), sections 7.1 and 7.2.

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

It rebuilds the app image with the commit inside, restarts the API and the worker, and
keeps the `data` volume. The API applies new migrations when it starts. Rebuild the
sandbox image first (`sudo docker build --tag leetkob-sandbox docker/sandbox`) only when
`docker/sandbox/` changed.

**Where each environment's configuration lives.** Nothing secret is in git.

| Environment | Configuration                                                                                                                                                                            | Secrets                                         |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| The VM      | `/etc/leetkob/leetkob.env`, root-only (mode 600). Its keys are listed in [`deploy/leetkob.env.example`](deploy/leetkob.env.example); Compose passes each service only the ones it names. | The model key and `SEED_PASSWORD`, in that file |
| CI          | `.github/workflows/`; the real-model `checker` job reads the repository secrets.                                                                                                         | `LLM_API_KEY`, `LLM_MODEL` (repository secrets) |
| A laptop    | `.env`, copied from [`.env.example`](.env.example), git-ignored.                                                                                                                         | Your own key, if any (`MODEL_OFF=1` needs none) |

`LAB_COST_CAP_USD` sets the estimated model budget per lab for all models. The worker defaults to USD 1.50 when the variable is missing or empty. An explicit value in the VM environment file takes precedence through `deploy/compose.yaml`. A value of zero disables semantic calls. The worker checks spend before each call, so the last call can take the total over the cap.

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

## Find one submission in the logs (Q17)

Run this local PowerShell demo from the repo root. It uses an in-memory database, a fake sandbox and simulated Gemini responses. No key or Docker daemon is needed.

```powershell
$env:Q17_SHOW_LOGS = "1"
try {
  npm test -- tests/unit/worker.test.ts -t Q17
} finally {
  Remove-Item Env:Q17_SHOW_LOGS
}
```

The test prints the nine JSON events for one synthetic submission after checking privacy. Follow its `submissionId` between the API and worker. The API and worker entry points write one JSON object per line to stdout, with UTC `time`, `level`, `service` and `event`. Requests without an authorized submission use a route template without the raw URL or a submission ID.

| Event                                                 | What to verify                                                                                                                                                                                                                                                                               |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `submission.queued`                                   | The API returned 202. Use the ID in the response to find the submission.                                                                                                                                                                                                                     |
| `job.claimed`, `sandbox.started`, `sandbox.completed` | The worker picked up that ID and recorded the sandbox result and duration.                                                                                                                                                                                                                   |
| `constraint.checked`                                  | Check the constraint code, verdict, decision source and any fallback reason. A `cost_cap` fallback makes no provider request.                                                                                                                                                                |
| `model.completed`                                     | One record per logical call. The demo's `[429, 200]` means one retry succeeded. A null slot means no HTTP response status was available for that attempt. Check `outcome` for timeouts and schema failures even with HTTP 200. Token counts and estimated USD cost cover the reported reply. |
| `job.judged`                                          | The worker committed the result. Its duration starts at claim and excludes time waiting in the queue. A lost lease produces `job.lost` instead.                                                                                                                                              |
| `http.completed`                                      | An authorized GET for the submission returns 200 and uses the same ID.                                                                                                                                                                                                                       |

After deployment, from the VM repository root, replace `sub-REPLACE` with the ID from the POST response. This read-only example selects only matching JSON records from both services.

```bash
sudo docker compose --env-file /etc/leetkob/leetkob.env --file deploy/compose.yaml --profile worker logs --since 30m --no-log-prefix api worker |
  python3 -c 'import json, sys
for line in sys.stdin:
    try:
        row = json.loads(line)
    except ValueError:
        continue
    if isinstance(row, dict) and row.get("submissionId") == sys.argv[1]:
        print(line.rstrip())' sub-REPLACE
```

Do not expose raw database rows or offline evaluation artifacts as application logs. They can contain prompts. See [the event fields](src/logging.ts) and [the privacy tests](tests/unit/worker.test.ts).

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
