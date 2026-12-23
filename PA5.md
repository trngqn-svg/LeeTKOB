# PA#5 — Final build, running and observed

## Walkthrough recording (criterion 2)

[Watch Demo LeetKOB on YouTube](https://youtu.be/RvXl48AJYu0)

The walkthrough covers lab creation, live judging, TA review, publication and appeals on the [public deployment](https://leetkob-hcmus.koreacentral.cloudapp.azure.com/app/). Compare the [running version](https://leetkob-hcmus.koreacentral.cloudapp.azure.com/version) with [the `pa5` release](https://github.com/trngqn-svg/LeeTKOB/tree/pa5).

## Deploy and roll back

The deployment is one VM in Azure Korea Central running `deploy/compose.yaml` (Caddy, the
API, the judge workers, the SQLite file on the `data` volume). The full runbook is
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
workers and Caddy, and
keeps the `data` volume. The API applies new migrations when it starts. Rebuild the
sandbox image first (`sudo docker build --tag leetkob-sandbox docker/sandbox`) only when
`docker/sandbox/` changed.

The worker profile defaults to two replicas. Both use the same SQLite volume and derive distinct queue owners from their container hostnames. Keep `WORKER_ID` unset. Check both containers with `sudo docker ps --filter label=com.docker.compose.service=worker`. To restore one worker, set `WORKER_REPLICAS=1` in `/etc/leetkob/leetkob.env` and repeat the Compose up command for the deployed revision with the same observability overlay. Drain the queue first. See [the baseline](load/RESULT.md) for the original single-worker measurements.

**Where each environment's configuration lives.** Nothing secret is in git.

| Environment | Configuration                                                                                                                                                                            | Secrets                                         |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| The VM      | `/etc/leetkob/leetkob.env`, root-only (mode 600). Its keys are listed in [`deploy/leetkob.env.example`](deploy/leetkob.env.example); Compose passes each service only the ones it names. | The model key and `SEED_PASSWORD`, in that file |
| CI          | `.github/workflows/`; the real-model `checker` job reads the repository secrets.                                                                                                         | `LLM_API_KEY`, `LLM_MODEL` (repository secrets) |
| A laptop    | `.env`, copied from [`.env.example`](.env.example), git-ignored.                                                                                                                         | Your own key, if any (`MODEL_OFF=1` needs none) |

`LAB_COST_CAP_USD` sets the estimated model budget per lab for all models. The worker defaults to USD 1.50 when the variable is missing or empty. An explicit value in the VM environment file takes precedence through `deploy/compose.yaml`. A value of zero disables semantic calls. The worker stops new semantic checks at the budget minus `LAB_COST_BUFFER_USD` (default USD 0.20), floored at zero. With defaults the threshold is USD 1.30. Set the buffer to zero to use the full budget. Each decision includes committed lab costs plus the current job’s uncommitted calls. Concurrent jobs can still spend more than the buffer before they commit. This is an estimate, with no atomic reservation. Skipped checks produce `unsure` with reason `cost_cap`. Hard rules continue. Reimport the updated dashboard to compare spend, budget and `leetkob_lab_soft_cap_usd`.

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

## Grafana Cloud setup and verification (Q18)

**Status** The [production dashboard](https://epicstork454.grafana.net/d/leetkob-operations/leetkob-c2b7-judge-operations) receives live data. See the [C2 rehearsal and C3 trace evidence](docs/evidence/pa5-c2-c3/README.md). The base deploy command above leaves export disabled. Keep both Compose files in subsequent deploys and worker scaling commands.

The API and each worker keep writing Q17 JSON to stdout. They also send the same selected fields, metrics and spans over OTLP/HTTP to Alloy on the private Compose network. Alloy forwards them over HTTPS to Grafana Cloud. It has no Docker socket, published port, database volume or model key. Only Alloy receives the Cloud token.

### Verify locally before using Cloud

```bash
npx vitest run tests/unit/worker.test.ts -t Q18
```

This uses SQLite in memory, a fake sandbox, a simulated model error and a loopback HTTP receiver. It checks the parent chain, queue depth before and after claim, cap, outcome, log correlation and absence of sensitive fixture values. No Cloud account or model quota is required.

### Connect a stack

1. Create a [Grafana Cloud stack](https://grafana.com/products/cloud/). In the Cloud portal open the stack's [OpenTelemetry connection details](https://grafana.com/docs/grafana-cloud/send-data/otlp/send-data-otlp/). Copy the HTTPS **base** endpoint ending in `/otlp` and the OTLP instance ID. Generate a stack-scoped access policy token with only `metrics:write`, `logs:write` and `traces:write`.
2. On the VM use `sudo touch /etc/leetkob/grafana.env`, `sudo chmod 600 /etc/leetkob/grafana.env` and `sudoedit /etc/leetkob/grafana.env`. Fill the following three values there. Use the raw token for Basic auth. Keep the file outside the clone. Never paste it into chat, a screenshot or a Compose config dump.

```dotenv
GRAFANA_OTLP_ENDPOINT=<HTTPS base endpoint from the OpenTelemetry tile>
GRAFANA_OTLP_INSTANCE_ID=<OTLP instance ID>
GRAFANA_OTLP_TOKEN=<raw access policy token>
```

3. From the checked-out release on the VM, after the normal VM and sandbox setup, run the following. The API applies migration 003 before workers start. Existing submissions can have a null parent.

```bash
observe() {
  sudo GIT_COMMIT="$(git rev-parse HEAD)" docker compose \
    --env-file /etc/leetkob/leetkob.env -f deploy/compose.yaml \
    -f deploy/compose.observability.yaml --profile worker "$@"
}
observe config --quiet && observe up --detach --build
observe ps
observe logs --since 5m alloy
```

4. In Grafana open **Dashboards → New → Import**, upload [grafana-dashboard.json](deploy/grafana-dashboard.json) and map Prometheus to the stack's metrics source, Loki to logs and Tempo to traces. Save the dashboard link for the team's read-only handover. Never give a viewer the ingest token.

### Check one submission

Use a test lab with a ban and a semantic constraint. Submit a solution that passes its sandbox tests. Record the `submissionId` returned with HTTP 202. Paste it into **Submission ID** on the dashboard and press Enter. This filters the logs and trace table. The graphs cover the deployment. Allow several 15-second export intervals for rate graphs.

- **Loki** should show `submission.queued`, `job.claimed`, sandbox events, checks and `job.judged`. In Explore use `{service_name=~"leetkob-api|leetkob-worker"} |= "sub-REPLACE"`.
- **Tempo** lists matching traces in **Submission traces**. Click the matching ID and choose **View trace on this dashboard**, or paste it into **Trace ID** and press Enter. With an empty Trace ID the detail panel can show a warning. [Open the recorded C3 trace](https://epicstork454.grafana.net/d/leetkob-operations/leetkob-c2b7-judge-operations?from=1797996360000&to=1797996600000&var-submission=sub-dcddcc9d-fa93-45be-acea-66d1d411e99b&var-traceId=962b8005bd80bfac531e40f16d1b9707) to see an example. Scroll to **Submission trace details** and expand **model.call → Span attributes**. When changing submissions, select the new trace as well. The API creates the parent and stores it with the submission. The worker restores it after claiming the row.

```text
POST /labs/:labId/submissions
  queue.wait
    worker.judge
      sandbox.run
      hard_rule.check
      model.call
      verdict.store
```

A model span carries the configured model, outcome, estimated USD and available token counts. One logical call can include HTTP retries, detailed in Q17. A failed sandbox test skips constraint checks. Model-off and cap fallbacks create no model call. A retry of a job measures age from the original submit time.

- **Prometheus** should show HTTP throughput and 4xx/5xx rates, queued count and oldest age, worker and end-to-end p95, model count by outcome, latency and failure rates including timeouts, unsure share and per-lab USD spend against the configured cap. Spend sums persisted call estimates before credits. Counts reset on worker restart. Unsure share uses all constraint checks in the rate window. Quiet windows can have no percentile or share. Short queues can drain between samples. Submission IDs appear only in logs and traces.

If all panels are empty, check Alloy logs for authentication or connection errors and verify the stack and time range. If only a graph is empty, inspect `leetkob_queue_depth` and `leetkob_model_seconds_count` in Explore and compare the data source and metric names. Keep a screenshot and one trace ID after live verification. The alert and its firing history belong to Q19.

To disable export, run the base deploy command with only `deploy/compose.yaml` on the same commit, then `observe stop alloy`. Keep the data volume. In-flight telemetry may be lost during outages. The judge never waits for a Cloud response.

## Judge deadline SLO and alert (Q19)

**Objective.** In each rolling five-minute window of submission deadlines, at least 95% of submissions must have a stored judge result within 300 seconds of submission. The clock runs from the API's `created_at` to the worker's `finished_at`, including queue time. A wrong answer is a judge result. Human review and Publish happen later.

**Why five minutes.** The [two-worker burst](load/RESULT.md) took 245.298 seconds to drain 80 submissions. We chose a five-minute deadline for that class size, allowing about 55 seconds beyond the observed drain time. This change delays detection of a stopped worker by four minutes. Check queue age for earlier signs of a backlog.

**Measurement.** At time T the API reads submissions created in (T − 10 minutes, T − 5 minutes] from SQLite every 15 seconds. This gives every submission the full 300 seconds. Each row counts once, including retries. The denominator is `leetkob_slo_eligible`. The numerator is `leetkob_slo_on_time`, judged rows with elapsed time from 0 through 300,000 ms. Late, queued, running and failed rows miss the deadline. A completed-job histogram alone would miss a stopped worker. See [window calculation](src/slo.ts) and [export](src/telemetry.ts).

**Alert.** [LeeTKOBJudgeDeadline in Grafana Cloud](https://epicstork454.grafana.net/alerting/grafana/aae8db24-8176-5470-80ac-feaf14de9732/view) evaluates the [Prometheus rule](deploy/judge-slo.yaml) every 30 seconds. A ratio below 0.95 for one continuous minute fires a warning. At 19 of 20 the objective is met. At 18 of 20 it is breached. Even a single missed submission in an otherwise empty window counts. A zero denominator or a sample at least 45 seconds old produces no ratio. The imported rule maps no data to OK, so Normal alone cannot establish compliance or detect an exporter outage.

**Triage.** In [the dashboard](https://epicstork454.grafana.net/d/leetkob-operations/leetkob-c2b7-judge-operations), compare queue depth and age with worker p95, model latency and timeouts. Check worker availability and inspect the affected submission trace. In Loki use `{service_name="leetkob-api"} |= "slo.window"` for the counts. The API logs changes and repeats windows containing any misses. In Prometheus use `leetkob_slo_on_time / (leetkob_slo_eligible > 0)` to check recovery. Check sample freshness separately with `time() - timestamp(leetkob_slo_eligible)`.

**Verified locally with the 300-second deadline on 2026-12-23.** The [combined drill log](docs/q19-local-drill.jsonl) includes both runs in UTC. The API queued `sub-8d10704a-384e-42ad-9c55-15c6ac43b6cf` at 04:56:21.439 with no worker. At 05:01:31.403 the first sample after the deadline recorded 0 of 1 on time. Prometheus recorded Pending at 05:01:39.732 and Firing at 05:02:39.732. The API still logged 0 of 1 at 05:02:42.552.

**Historical firing, 60-second deadline on 2026-12-22.** [API log and Prometheus ALERTS history](docs/q19-local-drill.jsonl) for this date come from one run using Fastify injection, SQLite in memory, Alloy v1.23.0 and Prometheus v3.17.0 with the original deadline. The fixture had no worker. No submitted code executed. The following timestamps are UTC.

| Time         | Observation                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| 09:39:17.126 | API returned 202 and logged `submission.queued` for `sub-159e5bd2-b008-421a-b2fa-02075e891e0a`.                         |
| 09:40:27.459 | API logged one eligible submission and zero on time.                                                                    |
| 09:40:39.732 | Prometheus recorded Pending.                                                                                            |
| 09:41:39.732 | Prometheus recorded Firing. The API still logged 0/1 at 09:41:42.500 and the alert API returned Firing at 09:41:42.927. |

Reproduce the 300-second drill from the repository root with Node, dependencies and local binaries. Use free loopback ports 14318, 19090 and 19234. The last command takes about seven minutes in real time, prints the JSON lines and stops its two child processes.

```bash
npx vitest run tests/unit/worker.test.ts -t Q19
promtool check rules deploy/judge-slo.yaml
promtool test rules deploy/judge-slo.test.yaml
node --import tsx deploy/slo-drill.mjs /absolute/path/to/prometheus /absolute/path/to/alloy
```

**Cloud rollout.** The rule was imported into the team's stack and evaluation resumed. The firing above is local. After deploying both Compose files, confirm fresh samples and match the Cloud rule history to Loki during the load test if it breaches the objective. Preserve the UTC time, counts and rule history. Never stop production workers just to manufacture a breach.

For the existing stack, deploy the API and update the summary on the existing Grafana rule to match the 300-second deadline. The API determines which rows count as on time. The ratio, alert threshold and pending period stay the same. Verify the summary after deployment.

For a new stack, use [Grafana's rule import](https://grafana.com/docs/grafana/latest/alerting/alerting-rules/alerting-migration/) under Alert rules → More → Import alert rules. Select Prometheus YAML, upload only `deploy/judge-slo.yaml`, select the stack's Prometheus source and the LeeTKOB folder, then confirm and resume evaluation if paused. Avoid importing a duplicate on the existing stack.

## Reproduce the 80-student burst (Q20)

Run from the repo root using Bash on a machine with Docker. Use the shared demo password provided privately for the TA and load students. The deployed API must include Q20. Its normal `db:seed` startup creates or refreshes `load01@leetkob.example` through `load80@leetkob.example` in class A. The API, workers, Docker sandbox and observability overlay stay on. Each run creates a new lab, uses real model quota on the deployment and leaves the submissions available for inspection.

```bash
docker build -t leetkob-load:pa5 ./load
read -rsp 'Demo password: ' LOAD_PASSWORD
printf '\n'
printf '%s\n' "$LOAD_PASSWORD" | docker run --rm -i leetkob-load:pa5 https://leetkob-hcmus.koreacentral.cloudapp.azure.com > run.json
result=$?
unset LOAD_PASSWORD
cat run.json
test "$result" -eq 0
```

The container reads one password from stdin. It needs no mounts, Docker socket, database access, Grafana token or model key. Keep the base URL on the trusted deployment. The runner rejects redirects. Standard error shows the new lab ID and periodic progress for capturing the [dashboard](https://epicstork454.grafana.net/d/leetkob-operations/leetkob-c2b7-judge-operations) during the run. Standard output holds the JSON report. A nonzero exit means setup or a run check failed. Inspect the report before starting another run.

1. The [runner](load/run.ts) reads `/version`, logs in as the TA and 80 distinct students, then creates a fresh class A lab with three tests, one hard rule and one semantic constraint. All students submit the same self-written merge sort. Authentication happens before the burst and counts towards the overall time budget.
2. All initial POSTs start together. `sentWithinMs` measures first-to-last dispatch, with a 10-second limit. `arrivalSpanMs` is the independent first-to-last creation span observed on the server, including successful retries. Only HTTP 429 is retried, respecting Retry-After. A lost response or 5xx never causes a second POST. `accepted` counts HTTP 202 responses. `submitStatuses` records final submission responses and `httpStatuses` includes all attempts and polling.
3. Every two seconds the class TA lists the entire lab. The runner compares student IDs and submission IDs to the responses. `missing` counts expected students without a row, `duplicates` counts extra rows per student and `unmatched202` counts accepted IDs missing from the expected student's rows. `failed` counts terminal judge failures. Inspect `unfinished`, `statuses` and `judgeResults` separately. An HTTP 202 alone cannot pass the run.
4. Server p50 and p95 use nearest ranks of `finishedAt - createdAt` for judged submissions, in milliseconds. `clientObserved` includes network, retry and polling delays. `drainMs` spans the first creation through the last terminal result in this lab, or null if any observed job remains unfinished. Inspect missing rows alongside drain time. The runner reserves 15 seconds of the 15-minute limit to print partial results.
5. The TA-only usage fields report persisted logical calls, distinct submissions reaching the model, estimated USD before credits and checks skipped at the lab cap. Retries inside one model call count once. A capped check can return unsure without a model call. These estimates cannot account for usage that the provider did not report.

For a local client test use `npx vitest run tests/unit/load.test.ts`. It uses fixtures and never runs submitted code or calls a real model. See the [Q21 production baseline](load/RESULT.md) for the runner output, dashboard and bottleneck analysis.

## Post-mortem

[2026-12-02 — The Gemini free-tier quota turned the CI eval gate red](docs/postmortem/2026-12-02-gemini-quota.md):
a real incident in CI, with the timeline linked to the runs, artifacts and commits of that day.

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
