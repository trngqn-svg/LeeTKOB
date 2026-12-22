import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";

const students = 80;
const budgetMs = 885_000;
const lab = {
  title: "PA5 deadline burst",
  statementMd:
    "Read n followed by n integers. Print the integers in ascending order, separated by spaces.",
  deadline: null,
  timeLimitMs: 2000,
  memoryLimitMb: 128,
  tests: [
    { input: "6\n3 -1 4 3 0 2\n", expectedOutput: "-1 0 2 3 3 4\n" },
    { input: "1\n7\n", expectedOutput: "7\n" },
    { input: "5\n5 4 3 2 1\n", expectedOutput: "1 2 3 4 5\n" },
  ],
  constraints: [
    {
      text: "Do not call `std::sort`, `std::stable_sort` or `qsort`.",
      deduction: 3,
    },
    {
      text: "Implement merge sort yourself, recursively or bottom-up.",
      deduction: 4,
    },
  ],
};
// Identical workload for every account. Execution belongs to the deployed sandbox.
const sourceCode = `#include <iostream>
#include <vector>
using V = std::vector<long long>;
void divide(V& a, V& tmp, int l, int r) {
    if (r-l < 2) return;
    int m = l+(r-l)/2;
    divide(a,tmp,l,m);
    divide(a,tmp,m,r);
    int i=l, j=m;
    for (int k=l;k<r;++k) {
        if (i<m && (j==r || a[i]<=a[j])) tmp[k]=a[i++];
        else tmp[k]=a[j++];
    }
    for (int k=l;k<r;++k) a[k]=tmp[k];
}
int main() {
    int n;
    if (!(std::cin>>n) || n<0) return 0;
    V a(n), tmp(n);
    for (auto& x:a) std::cin>>x;
    divide(a,tmp,0,n);
    for (int i=0;i<n;++i) {
        if (i) std::cout<<' ';
        std::cout<<a[i];
    }
    std::cout<<std::endl;
}`;

export interface Row {
  id: string;
  studentId: string;
  status: string;
  judgeResult: string | null;
  createdAt: string;
  finishedAt: string | null;
  modelCalls: number;
  modelCostUsd: number;
  cappedChecks: number;
}
function tally(items: string[]) {
  const counts: Record<string, number> = {};
  for (const item of items) counts[item] = (counts[item] ?? 0) + 1;
  return counts;
}
function terminal(r: Row) {
  return r.status === "failed" || r.status === "judged";
}
function percentiles(times: number[]) {
  const sorted = [...times].sort((a, b) => a - b);
  const rank = (p: number) => sorted[Math.ceil(sorted.length * p) - 1] ?? null;
  return { p50Ms: rank(0.5), p95Ms: rank(0.95) };
}

export function summarize(rows: Row[], ids: string[]) {
  const expected = new Set(ids);
  const matching = rows.filter((r) => expected.has(r.studentId));
  const unique = new Set(matching.map((r) => r.studentId));
  const judged = matching.filter(
    (r) => r.status === "judged" && r.judgeResult && r.finishedAt,
  );
  const starts = matching.map((r) => Date.parse(r.createdAt));
  const ends = matching.map((r) => Date.parse(r.finishedAt ?? ""));
  const usageAvailable = matching.every((r) =>
    [r.modelCalls, r.modelCostUsd, r.cappedChecks].every(Number.isFinite),
  );
  return {
    created: matching.length,
    unexpected: rows.length - matching.length,
    missing: ids.length - unique.size,
    duplicates: matching.length - unique.size,
    judged: judged.length,
    failed: matching.filter((r) => r.status === "failed").length,
    unfinished: matching.filter((r) => !terminal(r)).length,
    statuses: tally(matching.map((r) => r.status)),
    judgeResults: tally(judged.map((r) => r.judgeResult!)),
    ...percentiles(
      judged.map((r) => Date.parse(r.finishedAt!) - Date.parse(r.createdAt)),
    ),
    arrivalSpanMs: starts.length
      ? Math.max(...starts) - Math.min(...starts)
      : null,
    drainMs:
      matching.length && matching.every(terminal) && ends.every(Number.isFinite)
        ? Math.max(...ends) - Math.min(...starts)
        : null,
    modelSubmissions: usageAvailable
      ? matching.filter((r) => r.modelCalls > 0).length
      : null,
    modelCalls: usageAvailable
      ? matching.reduce((s, r) => s + r.modelCalls, 0)
      : null,
    costUsd: usageAvailable
      ? Number(matching.reduce((s, r) => s + r.modelCostUsd, 0).toFixed(10))
      : null,
    cappedChecks: usageAvailable
      ? matching.reduce((s, r) => s + r.cappedChecks, 0)
      : null,
  };
}

interface Options {
  baseUrl: string;
  password: string;
  request?: typeof fetch;
  pause?: (ms: number) => Promise<void>;
  progress?: (message: string) => void;
}
interface Reply {
  status: number;
  body: Record<string, unknown>;
}

export async function runLoad({
  baseUrl,
  password,
  request = fetch,
  pause = sleep,
  progress,
}: Options) {
  const url = new URL(baseUrl);
  if (
    !password ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
  )
    throw Error(
      "Use an HTTPS origin or local loopback and a non-empty seed password",
    );
  const start = performance.now();
  const startedAt = new Date().toISOString();
  const remaining = () => Math.floor(budgetMs - (performance.now() - start));
  const http: string[] = [];
  let retries429 = 0;
  async function call(
    path: string,
    token?: string,
    data?: object,
  ): Promise<Reply> {
    for (;;) {
      if (remaining() <= 0) return { status: 0, body: {} };
      const headers: Record<string, string> = {
        "content-type": "application/json",
      };
      if (token) headers.authorization = "Bearer " + token;
      let response: Response;
      try {
        response = await request(url.origin + path, {
          method: data ? "POST" : "GET",
          headers,
          body: data ? JSON.stringify(data) : undefined,
          redirect: "error",
          signal: AbortSignal.timeout(
            Math.max(1, Math.min(15000, remaining())),
          ),
        });
      } catch {
        http.push("network");
        return { status: 0, body: {} };
      }
      http.push(String(response.status));
      const body = await response.json().catch(() => ({}));
      if (response.status !== 429)
        return { status: response.status, body: body ?? {} };
      const value = response.headers.get("retry-after");
      const delay =
        value && /^\d+$/.test(value)
          ? Number(value) * 1000
          : Date.parse(value ?? "") - Date.now();
      const wait = Number.isFinite(delay) ? Math.max(1000, delay) : 1000;
      if (wait >= remaining()) return { status: 429, body: {} };
      await pause(wait);
      retries429++;
    }
  }
  async function login(name: string, role: string) {
    const r = await call("/auth/login", undefined, {
      email: name + "@leetkob.example",
      password,
    });
    const user = r.body.user as { role: string; id: string } | undefined;
    if (
      r.status !== 200 ||
      user?.role !== role ||
      !user.id ||
      typeof r.body.token !== "string"
    )
      throw Error("Login failed for " + role + " (HTTP " + r.status + ")");
    return { id: user.id, token: r.body.token };
  }
  const version = await call("/version");
  if (version.status !== 200 || typeof version.body.commit !== "string")
    throw Error("Version check failed (HTTP " + version.status + ")");
  const ta = await login("ta1", "ta");
  const accounts = [];
  for (let i = 0; i < students; i += 4) {
    accounts.push(
      ...(await Promise.all(
        Array.from({ length: 4 }, (_, n) =>
          login("load" + String(i + n + 1).padStart(2, "0"), "student"),
        ),
      )),
    );
  }
  const ids = accounts.map((a) => a.id);
  if (new Set(ids).size !== students)
    throw Error("Expected 80 distinct student IDs");
  const created = await call("/classes/class-a/labs", ta.token, lab);
  if (created.status !== 201 || typeof created.body.id !== "string")
    throw Error("Lab creation failed (HTTP " + created.status + ")");
  const labId = created.body.id;
  const path = "/labs/" + encodeURIComponent(labId) + "/submissions";
  progress?.(
    "Starting 80 submissions to " + labId + " on " + version.body.commit,
  );
  const burstAt = new Date().toISOString();
  const sends: number[] = [];
  const observed = new Map<string, number>();
  let rows: Row[] = [];
  let pollFailures = 0;
  let snapshots = 0;
  let nextUpdate = 0;
  const attempts = await Promise.all(
    accounts.map(async (a) => {
      sends.push(performance.now());
      return call(path, a.token, { sourceCode });
    }),
  );
  const accepted = attempts.filter((a) => a.status === 202).length;
  const sentWithinMs = Math.ceil(Math.max(...sends) - Math.min(...sends));
  // Reconcile the fresh lab even after a lost response. Never replay an ambiguous POST.
  while (remaining() > 0) {
    const result = await call(path, ta.token);
    if (result.status === 200 && Array.isArray(result.body.submissions)) {
      rows = result.body.submissions as Row[];
      snapshots++;
      if (performance.now() >= nextUpdate) {
        progress?.(
          JSON.stringify({
            at: new Date().toISOString(),
            labId,
            accepted,
            statuses: tally(rows.map((r) => r.status)),
          }),
        );
        nextUpdate = performance.now() + 30000;
      }
      for (const row of rows) {
        if (row.status === "judged" && !observed.has(row.studentId))
          observed.set(row.studentId, performance.now());
      }
      const found = new Set(rows.map((r) => r.id));
      const reconciled = attempts.every(
        (a) => a.status !== 202 || found.has(String(a.body.submissionId)),
      );
      if (rows.every(terminal) && reconciled) break;
    } else {
      pollFailures++;
      if (result.status >= 400 && result.status < 500) break;
    }
    await pause(Math.max(0, Math.min(2000, remaining())));
  }
  const metrics = summarize(rows, ids);
  const http5xx = http.filter((s) => s.startsWith("5")).length;
  const unmatched202 = attempts.filter(
    (a, i) =>
      a.status === 202 &&
      !rows.some((r) => r.id === a.body.submissionId && r.studentId === ids[i]),
  ).length;
  const elapsedMs = Math.ceil(performance.now() - start);
  const ok =
    accepted === students &&
    snapshots > 0 &&
    metrics.judged === students &&
    metrics.duplicates === 0 &&
    metrics.unexpected === 0 &&
    metrics.missing === 0 &&
    metrics.failed === 0 &&
    metrics.unfinished === 0 &&
    unmatched202 === 0 &&
    http5xx === 0 &&
    sentWithinMs <= 10000 &&
    elapsedMs < 900000 &&
    metrics.modelCalls !== null;
  return {
    ok,
    baseUrl: url.origin,
    commit: version.body.commit,
    labId,
    startedAt,
    burstAt,
    elapsedMs,
    students,
    sentWithinMs,
    accepted,
    notAccepted: students - accepted,
    unmatched202,
    submitStatuses: tally(
      attempts.map((r) => (r.status ? String(r.status) : "network/timeout")),
    ),
    httpStatuses: tally(http),
    http5xx,
    retries429,
    pollFailures,
    snapshots,
    ...metrics,
    clientObserved: percentiles(
      ids.flatMap((id, i) =>
        observed.has(id) ? [Math.ceil(observed.get(id)! - sends[i]!)] : [],
      ),
    ),
    sampleSubmissionId: rows[0]?.id ?? null,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const report = await runLoad({
      progress: (line) => console.error(line),
      baseUrl: process.argv[2] ?? "",
      password: readFileSync(0, "utf8").replace(/[\r\n]+$/, ""),
    });
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) process.exitCode = 1;
  } catch (e) {
    console.error(
      JSON.stringify({
        ok: false,
        error: e instanceof Error ? e.message : "Setup failed",
      }),
    );
    process.exitCode = 1;
  }
}
