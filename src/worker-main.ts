// npm run worker: the judge worker process, next to the API (ARCHITECTURE section 2.3).
// It shares the SQLite file at DB_PATH with the API and is the only process that reaches
// Docker. It stops after the job in hand on SIGTERM (docker stop) or SIGINT (Ctrl+C).
import { createTelemetry } from "./telemetry.ts";
import { emit, stdoutLog } from "./logging.ts";
import { hostname } from "node:os";
import { openDatabase } from "./db/connection.ts";
import { createPipelineFromEnv } from "./judge/pipeline.ts";
import { runInSandbox } from "./judge/sandbox.ts";
import { readWorkerConfig } from "./worker-config.ts";
import { startWorker } from "./worker.ts";

const config = readWorkerConfig(
  process.env,
  `worker-${hostname()}-${process.pid}`,
);
const judgeConstraints = createPipelineFromEnv(process.env);

const db = openDatabase(config.dbPath);
const telemetry = createTelemetry(
  "worker",
  process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
);
const lifecycleLog = telemetry?.sink(stdoutLog) ?? stdoutLog;
const worker = startWorker(
  {
    db,
    writeLog: stdoutLog,
    telemetry,
    queue: config.queue,
    now: () => new Date(),
    runInSandbox,
    judgeConstraints,
    // The sample of the passes is drawn by the API once judging is over (src/db/sample.ts),
    // so the worker samples none. shortcut: per-pass hook kept for its tests, remove after PA#4.
    samplePass: () => false,
  },
  { pollMs: 1000 },
);
emit(lifecycleLog, "info", { service: "worker", event: "worker.started" });

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  emit(lifecycleLog, "info", { service: "worker", event: "worker.stopping" });
  await worker.stop();
  await telemetry?.shutdown();
  db.close();
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
