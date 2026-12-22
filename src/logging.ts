import type { Telemetry } from "./telemetry.ts";
import type { FastifyInstance } from "fastify";
import type {
  ConstraintResult,
  JudgeResult,
  ModelCallRecord,
} from "./judge/types.ts";

export type LogSink = (line: string) => void;
export const stdoutLog: LogSink = (line) => {
  process.stdout.write(line + "\n");
};

type Level = "info" | "warn" | "error";
type ApiEvent =
  | { event: "slo.window"; eligible: number; onTime: number }
  | { event: "api.started"; port: number }
  | {
      event: "http.completed" | "submission.queued";
      method: string;
      route: string;
      httpStatus: number;
      durationMs: number;
      submissionId?: string;
    };
type JobEvent =
  | {
      event:
        | "job.claimed"
        | "sandbox.started"
        | "job.lost"
        | "sandbox.unavailable"
        | "job.released";
    }
  | {
      event: "sandbox.completed" | "job.judged";
      judgeResult: JudgeResult;
      durationMs: number;
    }
  | {
      event: "constraint.checked";
      constraintCode: string;
      decidedBy: ConstraintResult["decidedBy"];
      verdict: ConstraintResult["verdict"];
      reason?: string;
    }
  | {
      event: "model.completed";
      constraintCode: string;
      model: string;
      httpStatuses: readonly (number | null)[];
      httpStatus: number | null;
      retryCount: number;
      outcome: ModelCallRecord["outcome"];
      latencyMs: number;
      promptTokens: number | null;
      completionTokens: number | null;
      costUsd: number;
    };
export type LogEntry =
  | ({ service: "api" } & ApiEvent)
  | ({ service: "worker" } & (
      | { event: "worker.started" | "worker.stopping" | "worker.error" }
      | (JobEvent & { submissionId: string })
    ));

// Only build events from explicit fields. Never serialize a request, error, job,
// model record (contains the prompt), provider response or student code.
export function emit(
  sink: LogSink | undefined,
  level: Level,
  fields: LogEntry,
) {
  if (!sink) return;
  try {
    sink(JSON.stringify({ time: new Date().toISOString(), level, ...fields }));
  } catch {
    // A logging failure must not turn a committed submission into a retry.
  }
}

export function jobLogger(sink: LogSink | undefined, submissionId: string) {
  return (level: Level, fields: JobEvent) =>
    emit(sink, level, { service: "worker", submissionId, ...fields });
}

export function logChecks(
  log: ReturnType<typeof jobLogger>,
  results: ConstraintResult[],
) {
  for (const result of results) {
    const { constraintCode, verdict, decidedBy, modelCall } = result;
    if (modelCall) {
      const {
        model,
        latencyMs,
        costUsd,
        promptTokens,
        completionTokens,
        outcome,
        httpStatuses = [],
      } = modelCall;
      log(outcome === "ok" ? "info" : "warn", {
        event: "model.completed",
        constraintCode,
        model,
        outcome,
        latencyMs,
        costUsd,
        promptTokens,
        completionTokens,
        httpStatuses,
        httpStatus: httpStatuses.at(-1) ?? null,
        retryCount: Math.max(0, httpStatuses.length - 1),
      });
    }
    log(decidedBy === "fallback" ? "warn" : "info", {
      event: "constraint.checked",
      constraintCode,
      verdict,
      decidedBy,
      reason: decidedBy === "fallback" ? result.reason : undefined,
    });
  }
}

export function registerHttpLogs(
  app: FastifyInstance,
  sink?: LogSink,
  telemetry?: Telemetry,
) {
  app.addHook("onResponse", async (request, reply) => {
    const httpStatus = reply.statusCode;
    // The POST response carries the generated ID. On reads, only accept
    // server-shaped IDs after authorization. Never use raw URLs or request IDs.
    const route = request.routeOptions.url ?? "unmatched";
    const queued = httpStatus === 202 && route === "/labs/:labId/submissions";
    const location = reply.getHeader("location");
    const params = request.params as { submissionId?: string } | undefined;
    const candidate =
      queued && typeof location === "string"
        ? location.split("/").at(-1)
        : httpStatus < 400
          ? params?.submissionId
          : undefined;
    const submissionId =
      candidate &&
      /^sub-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(candidate)
        ? candidate
        : undefined;
    emit(
      telemetry?.response(request, httpStatus, sink) ?? sink,
      httpStatus >= 500 ? "error" : httpStatus >= 400 ? "warn" : "info",
      {
        service: "api",
        event: queued ? "submission.queued" : "http.completed",
        method: request.method,
        route,
        httpStatus,
        durationMs: Math.round(reply.elapsedTime),
        submissionId,
      },
    );
  });
}
