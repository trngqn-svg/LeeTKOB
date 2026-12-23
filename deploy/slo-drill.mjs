// Local Q19 exercise. No production DB, Cloud token, sandbox or model.
// node --import tsx deploy/slo-drill.mjs <prometheus binary> <alloy binary>
import { argv } from "node:process";
import { URL } from "node:url";
import console from "node:console";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, copyFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { deadlineMs } from "../src/slo.ts";
import { buildApp } from "../src/app.ts";
import { createStore } from "../src/store.ts";
import { createTelemetry } from "../src/telemetry.ts";
import { openDatabase } from "../src/db/connection.ts";
import { migrate } from "../src/db/migrate.ts";
import { seedAccounts } from "../src/db/seed.ts";

const { fetch } = globalThis;
const [, , prometheus, alloy] = argv;
if (!prometheus || !alloy) throw Error("Pass paths to Prometheus and Alloy");
const dir = mkdtempSync(join(tmpdir(), "leetkob-slo-"));
const base = "http://127.0.0.1:19090";
copyFileSync(
  new URL("./judge-slo.yaml", import.meta.url),
  join(dir, "judge-slo.yaml"),
);
writeFileSync(join(dir, "prom.yml"), "rule_files: [judge-slo.yaml]\n");
writeFileSync(
  join(dir, "drill.alloy"),
  `
otelcol.receiver.otlp "local" {
  http {
    endpoint = "127.0.0.1:14318"
  }
  output {
    metrics = [otelcol.exporter.prometheus.local.input]
  }
}
otelcol.exporter.prometheus "local" {
  forward_to = [prometheus.remote_write.local.receiver]
}
prometheus.remote_write "local" {
  endpoint {
    url = "${base}/api/v1/write"
  }
}
`,
);
const children = [];
function start(binary, ...args) {
  const proc = spawn(binary, args, {
    cwd: dir,
    windowsHide: true,
    stdio: ["ignore", "ignore", "inherit"],
  });
  children.push(proc);
}
function checkProcesses() {
  if (children.some((p) => p.exitCode !== null))
    throw Error("Drill process exited early. Check ports and binary versions.");
}
const db = openDatabase(":memory:");
const password = randomUUID();
migrate(db);
seedAccounts(db, password);
db.exec(
  "INSERT INTO labs(id,class_id,title,statement_md,created_by) VALUES ('slo-test','class-a','Local drill','Fixture','u-ta-1')",
);
const log = (line) => console.log(line);
const api = createTelemetry("api", "http://127.0.0.1:14318", db, 1.5, log);
const app = buildApp(createStore({ users: [], labs: [] }), db, log, api);
try {
  start(
    prometheus,
    "--config.file=prom.yml",
    "--web.listen-address=127.0.0.1:19090",
    "--web.enable-remote-write-receiver",
    "--log.level=warn",
  );
  start(
    alloy,
    "run",
    "--disable-reporting",
    "--server.http.listen-addr=127.0.0.1:19234",
    "drill.alloy",
  );
  await sleep(4000);
  checkProcesses();
  const login = await app.inject({
    method: "POST",
    url: "/auth/login",
    payload: { email: "student1@leetkob.example", password },
  });
  const result = await app.inject({
    method: "POST",
    url: "/labs/slo-test/submissions",
    headers: { authorization: "Bearer " + login.json().token },
    payload: { sourceCode: "int main(){}" },
  });
  if (result.statusCode !== 202)
    throw Error("Fixture submission failed: " + result.statusCode);
  // Deliberately leave the new row queued. No changes to worker settings or clocks.
  // Allow for telemetry export, rule evaluation and the one-minute pending period.
  const polls = Math.ceil((deadlineMs + 170_000) / 5000);
  for (let i = 0; i < polls; i++) {
    await sleep(5000);
    checkProcesses();
    const response = await fetch(base + "/api/v1/alerts");
    if (!response.ok) throw Error("Cannot read local alert history");
    const alert = (await response.json()).data.alerts.find(
      (a) => a.labels.alertname === "LeeTKOBJudgeDeadline",
    );
    if (!alert) continue;
    console.log(
      JSON.stringify({
        time: new Date().toISOString(),
        event: "prometheus.alert",
        ...alert,
      }),
    );
    if (alert.state === "firing") break;
    if (i === polls - 1) throw Error("Still pending");
  }
  const history = await (
    await fetch(
      base +
        "/api/v1/query?query=" +
        encodeURIComponent('ALERTS{alertname="LeeTKOBJudgeDeadline"}[5m]'),
    )
  ).json();
  console.log(JSON.stringify(history));
  if (!history.data.result.some((r) => r.metric.alertstate === "firing"))
    throw Error("Missing firing history");
} finally {
  await app.close();
  await api.shutdown();
  db.close();
  for (const proc of children) proc.kill();
}
