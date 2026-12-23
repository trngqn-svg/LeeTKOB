import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { FastifyInstance, FastifyRequest } from "fastify";
import {
  ROOT_CONTEXT,
  trace,
  SpanKind,
  SpanStatusCode,
  defaultTextMapGetter,
  defaultTextMapSetter,
  type Span,
} from "@opentelemetry/api";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  BasicTracerProvider,
  BatchSpanProcessor,
} from "@opentelemetry/sdk-trace-base";
import {
  MeterProvider,
  PeriodicExportingMetricReader,
} from "@opentelemetry/sdk-metrics";
import {
  LoggerProvider,
  BatchLogRecordProcessor,
} from "@opentelemetry/sdk-logs";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { readJudgeWindow } from "./slo.ts";
import { emit, type LogEntry, type LogSink } from "./logging.ts";
import type { ClaimedJob } from "./db/queue.ts";
import type { ConstraintResult } from "./judge/types.ts";

const httpSpans = new WeakMap<FastifyRequest, Span>();
const propagation = new W3CTraceContextPropagator();
const contextOf = (span: Span) => trace.setSpan(ROOT_CONTEXT, span);
export function submissionParent(request: FastifyRequest, id: string) {
  const span = httpSpans.get(request);
  if (!span) return null;
  span.setAttribute("submissionId", id);
  const carrier: Record<string, string> = {};
  propagation.inject(contextOf(span), carrier, defaultTextMapSetter);
  return carrier.traceparent ?? null;
}
export function finishSpan(span?: Span, error = false) {
  if (error) span?.setStatus({ code: SpanStatusCode.ERROR });
  span?.end();
}

export type Telemetry = NonNullable<ReturnType<typeof createTelemetry>>;
export type JobTrace = ReturnType<Telemetry["claim"]>;

// Explicit instrumentation only. No automatic capture of headers, URLs, SQL or exceptions.
export function createTelemetry(
  service: "api" | "worker",
  endpoint?: string,
  db?: DatabaseSync,
  cap?: number,
  writeLog?: LogSink,
  softCap = cap,
) {
  if (!endpoint) return;
  const resource = resourceFromAttributes({
    "service.name": "leetkob-" + service,
    "service.instance.id": randomUUID(),
  });
  const config = (signal: string) => ({
    url: endpoint.replace(/\/$/, "") + "/v1/" + signal,
    timeoutMillis: 3000,
  });
  const traces = new BasicTracerProvider({
    resource,
    spanProcessors: [
      new BatchSpanProcessor(new OTLPTraceExporter(config("traces"))),
    ],
  });
  const logs = new LoggerProvider({
    resource,
    processors: [
      new BatchLogRecordProcessor(new OTLPLogExporter(config("logs"))),
    ],
  });
  const metrics = new MeterProvider({
    resource,
    readers: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter(config("metrics")),
        exportIntervalMillis: 15000,
        exportTimeoutMillis: 5000,
      }),
    ],
  });
  const tracer = traces.getTracer("leetkob");
  const logger = logs.getLogger("leetkob");
  const meter = metrics.getMeter("leetkob");
  const requests = meter.createCounter("leetkob_requests_total");
  const checks = meter.createCounter("leetkob_checks_total");
  const seconds = (name: string) =>
    meter.createHistogram(name, {
      advice: {
        explicitBucketBoundaries: [
          0.05, 0.25, 1, 2, 5, 10, 20, 30, 60, 120, 300,
        ],
      },
    });
  const model = seconds("leetkob_model_seconds");
  const judge = seconds("leetkob_judge_seconds");
  const total = seconds("leetkob_submission_seconds");
  if (service === "api" && db && cap !== undefined) {
    // One reader for the shared database, regardless of worker replica count.
    const eligible = meter.createObservableGauge("leetkob_slo_eligible");
    const onTime = meter.createObservableGauge("leetkob_slo_on_time");
    let previous = "";
    const depth = meter.createObservableGauge("leetkob_queue_depth");
    const age = meter.createObservableGauge("leetkob_queue_oldest_seconds");
    const spend = meter.createObservableGauge("leetkob_lab_spend_usd");
    const limit = meter.createObservableGauge("leetkob_lab_cap_usd");
    const threshold = meter.createObservableGauge("leetkob_lab_soft_cap_usd");
    meter.addBatchObservableCallback(
      (result) => {
        const counts = readJudgeWindow(db, new Date());
        result.observe(eligible, counts.eligible);
        result.observe(onTime, counts.onTime);
        const key = counts.eligible + "/" + counts.onTime;
        const missed = counts.eligible > counts.onTime;
        if (missed || key !== previous) {
          emit(sink(writeLog), missed ? "warn" : "info", {
            service: "api",
            event: "slo.window",
            ...counts,
          });
          previous = key;
        }
        const queue = db
          .prepare(
            "SELECT COUNT(*) AS n, MIN(created_at) AS oldest FROM submissions WHERE status='queued'",
          )
          .get()!;
        result.observe(depth, Number(queue.n));
        result.observe(
          age,
          queue.oldest
            ? Math.max(
                0,
                (Date.now() - Date.parse(String(queue.oldest))) / 1000,
              )
            : 0,
        );
        for (const row of db
          .prepare(
            `SELECT l.id, COALESCE(SUM(mc.cost_usd),0) AS spent FROM labs l
LEFT JOIN submissions s ON s.lab_id=l.id LEFT JOIN model_calls mc ON mc.submission_id=s.id GROUP BY l.id`,
          )
          .all()) {
          const labels = { lab: String(row.id) };
          result.observe(spend, Number(row.spent), labels);
          result.observe(limit, cap, labels);
          result.observe(threshold, softCap ?? cap, labels);
        }
      },
      [depth, age, spend, limit, threshold, eligible, onTime],
    );
  }

  // Mirror only the JSON produced by the Q17 allowlist.
  function sink(write?: LogSink, span?: Span): LogSink {
    return (line) => {
      write?.(line);
      const event = JSON.parse(line) as LogEntry & { level: string };
      logger.emit({
        body: line,
        severityText: event.level.toUpperCase(),
        context: span ? contextOf(span) : ROOT_CONTEXT,
      });
      if (event.service === "api" && "httpStatus" in event) {
        requests.add(1, {
          route: event.route,
          status: String(event.httpStatus),
        });
      } else if (event.event === "model.completed") {
        model.record(event.latencyMs / 1000, {
          model: event.model,
          outcome: event.outcome,
        });
      } else if (event.event === "constraint.checked") {
        checks.add(1, { verdict: event.verdict });
      } else if (event.event === "job.judged") {
        judge.record(event.durationMs / 1000);
      }
    };
  }
  return {
    sink,
    register(app: FastifyInstance) {
      app.addHook("onRequest", async (req) => {
        const route = req.routeOptions.url ?? "unmatched";
        httpSpans.set(
          req,
          tracer.startSpan(
            req.method + " " + route,
            {
              kind: SpanKind.SERVER,
              attributes: {
                "http.route": route,
                "http.request.method": req.method,
              },
            },
            ROOT_CONTEXT,
          ),
        );
      });
    },
    response(req: FastifyRequest, status: number, write?: LogSink) {
      const span = httpSpans.get(req);
      span?.setAttribute("http.response.status_code", status);
      finishSpan(span, status >= 500);
      return sink(write, span);
    },
    claim(job: ClaimedJob, now: Date, write?: LogSink) {
      const parent = propagation.extract(
        ROOT_CONTEXT,
        { traceparent: job.traceparent ?? "" },
        defaultTextMapGetter,
      );
      const attributes = { submissionId: job.id };
      const queue = tracer.startSpan(
        "queue.wait",
        { attributes, startTime: job.queuedAt ?? now },
        parent,
      );
      queue.end(now);
      const span = tracer.startSpan(
        "worker.judge",
        { attributes, kind: SpanKind.CONSUMER },
        contextOf(queue),
      );
      const start = (name: string) =>
        tracer.startSpan(name, {}, contextOf(span));
      return {
        start,
        write: sink(write, span),
        check(child: Span | undefined, result: ConstraintResult) {
          if (!child) return;
          child.setAttribute("verdict", result.verdict);
          const call = result.modelCall;
          if (call) {
            child.setAttributes({
              "gen_ai.request.model": call.model,
              "cost.usd": call.costUsd,
              outcome: call.outcome,
            });
            if (call.promptTokens !== null)
              child.setAttribute(
                "gen_ai.usage.input_tokens",
                call.promptTokens,
              );
            if (call.completionTokens !== null)
              child.setAttribute(
                "gen_ai.usage.output_tokens",
                call.completionTokens,
              );
          }
          finishSpan(
            child,
            call ? call.outcome !== "ok" : result.decidedBy === "fallback",
          );
        },
        end(success: boolean, at: Date) {
          if (success && job.queuedAt)
            total.record(
              Math.max(0, (at.getTime() - job.queuedAt.getTime()) / 1000),
            );
          finishSpan(span, !success);
        },
      };
    },
    flush: () =>
      Promise.all([
        traces.forceFlush(),
        logs.forceFlush(),
        metrics.forceFlush(),
      ]),
    shutdown: () =>
      Promise.allSettled([
        traces.shutdown(),
        logs.shutdown(),
        metrics.shutdown(),
      ]),
  };
}
