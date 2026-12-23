# Q21 production load test

On 23 December 2026 (UTC+7), we ran [the Q20 client](run.ts) once against [production](https://leetkob-hcmus.koreacentral.cloudapp.azure.com) at [d4042cc](https://github.com/trngqn-svg/LeeTKOB/commit/d4042cc330aeb682775f89db6c3e8c56184cad48). The JSON below gives exact UTC times. The [main CI run](https://github.com/trngqn-svg/LeeTKOB/actions/runs/51126307326) finished successfully before the burst.

The client ran in a separate container on the same 2-vCPU VM (3,855 MiB RAM) and called the public HTTPS URL. This measures the server under a simultaneous submission burst, without simulating 80 different network paths. The client authenticated 80 distinct students before submitting. One worker ran the Docker sandbox and used `gemini-helium`. Alloy stayed on.

## During the burst

![Grafana during the run, showing 33 queued jobs, rising queue age and 46 successful model calls](baseline-dashboard.jpg)

Captured around 00:57 local time. Grafana shows sampled metrics across the deployment. The runner below uses timestamps from this lab for exact percentiles. Its first poll saw 79 queued and one running, before the first dashboard sample caught the burst.

**The Q19 deadline was missed.** Only 12 of 80 submissions (15%) finished within 60 seconds, against a 95% target. The API logged `slo.window` with 80 eligible and 12 on time at 17:54:09.998 UTC. [Grafana rule history](https://epicstork454.grafana.net/alerting/grafana/aae8db24-8176-5470-80ac-feaf14de9732/view?tab=history) showed Pending at 00:55:10 and Alerting at 00:56:10 local time. The 15-minute load-test limit is a separate check.

At 01:01:10 Grafana returned to Normal (NoData). The API had logged zero eligible submissions at 00:59:10 local time. The burst had aged out of the window, so this transition gives no evidence of faster judging.

## What limited throughput

**One worker saturated first.** All 80 submissions arrived within 1.042 seconds. They drained in 399.579 seconds, about 12 jobs per minute. The runner finished in 403.614 seconds including setup. SQLite showed one attempt per student and all 80 judged. No submission was missing or duplicated, and the runner saw no 5xx.

| Stage                  |      Mean |       p95 |
| ---------------------- | --------: | --------: |
| Queue wait             | 199.027 s | 374.588 s |
| Worker service         |   4.988 s |   5.720 s |
| Sandbox within service |   2.139 s |   2.297 s |
| Model within service   |   2.830 s |   3.560 s |
| Creation to result     | 204.015 s | 379.662 s |

Queue wait and service use SQLite creation, start and finish times. The two component timings come from worker events matched by submission ID. Each p95 is a separate nearest rank. The worker spent about 399 seconds serving jobs during a 399.579-second drain. Queue wait dominated even though the queue steadily shrank.

- Across 81 five-second host samples from `/proc/stat` and `/proc/meminfo`, CPU busy averaged 17.42% and peaked at 48.7%. Available memory stayed at or above 2,652 MiB. These samples include the load client and can miss shorter peaks.
- Worker logs showed 80 hard-rule passes and 80 model passes. All 80 Gemini requests returned HTTP 200 without retries. Estimated cost before credits was $0.4847985. No check hit the cap.

## Follow-up change

The [two-worker change](https://github.com/trngqn-svg/LeeTKOB/commit/3b9a131) lets a second job run while the first waits for Gemini. The [budget buffer](https://github.com/trngqn-svg/LeeTKOB/commit/0a581cc) leaves USD 0.20 for outstanding calls. The measurements above are from one worker only. Deployment and a second run are pending. Compare queue wait, CPU, provider responses and spend on the same VM and workload. Even doubling throughput at the observed service time would fall short of the 76 completions needed in the first minute.

## Runner output

```json
{
  "ok": true,
  "baseUrl": "https://leetkob-hcmus.koreacentral.cloudapp.azure.com",
  "commit": "d4042cc330aeb682775f89db6c3e8c56184cad48",
  "labId": "lab-a54d233d-048d-4b69-869b-bc52136953b3",
  "startedAt": "2026-12-22T17:52:56.315Z",
  "burstAt": "2026-12-22T17:52:59.875Z",
  "elapsedMs": 403614,
  "students": 80,
  "sentWithinMs": 13,
  "accepted": 80,
  "notAccepted": 0,
  "unmatched202": 0,
  "submitStatuses": {
    "202": 80
  },
  "httpStatuses": {
    "200": 282,
    "201": 1,
    "202": 80
  },
  "http5xx": 0,
  "retries429": 0,
  "pollFailures": 0,
  "snapshots": 200,
  "created": 80,
  "unexpected": 0,
  "missing": 0,
  "duplicates": 0,
  "judged": 80,
  "failed": 0,
  "unfinished": 0,
  "statuses": {
    "judged": 80
  },
  "judgeResults": {
    "accepted": 80
  },
  "p50Ms": 201034,
  "p95Ms": 379662,
  "arrivalSpanMs": 1042,
  "drainMs": 399579,
  "modelSubmissions": 80,
  "modelCalls": 80,
  "costUsd": 0.4847985,
  "cappedChecks": 0,
  "clientObserved": {
    "p50Ms": 203583,
    "p95Ms": 381997
  },
  "sampleSubmissionId": "sub-0237487b-5868-42da-985f-55459fbbe768"
}
```
