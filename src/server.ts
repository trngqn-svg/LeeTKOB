import { readPipelineConfig, softCapUsd } from "./judge/pipeline.ts";
import { createTelemetry } from "./telemetry.ts";
import { stdoutLog, emit } from "./logging.ts";
import { buildApp } from "./app.ts";
import { DEFAULT_DB_PATH, openDatabase } from "./db/connection.ts";
import { createStore } from "./store.ts";

// The schema and the accounts come from `npm run db:seed`, run before the server.
const db = openDatabase(process.env.DB_PATH || DEFAULT_DB_PATH);

// The store only carries the clock now: every route reads the database.
const budget = readPipelineConfig({
  MODEL_OFF: "1",
  LAB_COST_CAP_USD: process.env.LAB_COST_CAP_USD,
}).costCapUsd;
const telemetry = createTelemetry(
  "api",
  process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
  db,
  budget,
  stdoutLog,
  softCapUsd(budget, process.env),
);
const app = buildApp(
  createStore({ users: [], labs: [] }),
  db,
  stdoutLog,
  telemetry,
);
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "127.0.0.1";
await app.listen({ port, host });
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  await app.close();
  await telemetry?.shutdown();
  db.close();
}
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
emit(telemetry?.sink(stdoutLog) ?? stdoutLog, "info", {
  service: "api",
  event: "api.started",
  port,
});
