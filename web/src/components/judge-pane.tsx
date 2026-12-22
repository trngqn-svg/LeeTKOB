import { Fragment } from "react";
import { cn } from "../lib/cn.ts";
import {
  isFinal,
  resultLabel,
  shortDate,
  shortId,
  submissionPill,
} from "../lib/format.ts";
import type { Submission } from "../lib/types.ts";
import { Pill } from "./ui/pill.tsx";

/** One chip per test. A student never sees a test's input or output (FAQ-02). */
export function TestChips({
  submission,
  testCount,
}: {
  submission: Submission;
  testCount: number;
}) {
  const tests = submission.judgeDetail?.tests ?? [];
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-1.5 font-mono text-xs">
      {Array.from({ length: Math.max(testCount, tests.length) }, (_, i) => {
        const test = tests[i];
        return (
          <div
            key={i}
            className={cn(
              "rounded px-2 py-1.5",
              test === undefined
                ? "bg-panel-hover text-muted"
                : test.result === "passed"
                  ? "bg-ok/15 text-ok"
                  : "bg-bad/15 text-bad",
            )}
          >
            Test {i + 1}
            {test
              ? test.result === "passed"
                ? ` ✓ ${test.timeMs} ms`
                : ` ✗ ${resultLabel(test.result)}`
              : isFinal(submission.status) && " · không chạy"}
          </div>
        );
      })}
    </div>
  );
}

/** Where a submission is, moving from queued to its result without a reload. */
export function JudgePane({
  submission,
  testCount,
}: {
  submission: Submission;
  testCount: number;
}) {
  const pill = submissionPill(submission);
  const step = { queued: 0, running: 1, judged: 2, failed: 2 }[
    submission.status
  ];
  const message = submission.judgeDetail?.compilerMessage;
  return (
    <div className="space-y-3" aria-live="polite">
      <div className="flex flex-wrap items-center gap-3">
        <strong>Kết quả chấm</strong>
        <Pill tone={pill.tone} className="font-semibold">
          {pill.label}
        </Pill>
        <span className="text-muted">
          Bài nộp {shortId(submission.id)} · {shortDate(submission.createdAt)}
          {!isFinal(submission.status) && " · tự cập nhật, không cần tải lại"}
        </span>
      </div>
      <div className="flex items-center gap-2 text-xs">
        {["Đã xếp hàng", "Đang chạy", "Kết quả"].map((label, i) => (
          <Fragment key={label}>
            {i > 0 && <span className="text-muted">→</span>}
            <span
              className={
                i < step || (i === 2 && step === 2)
                  ? submission.status === "failed" && i === 2
                    ? "text-bad"
                    : "text-ok"
                  : i === step
                    ? "text-warn"
                    : "text-muted"
              }
            >
              {i <= step ? "●" : "○"} {label}
            </span>
          </Fragment>
        ))}
      </div>
      {submission.status === "failed" && (
        <p className="text-bad">
          Hệ thống chấm gặp lỗi, không phải do code của bạn. Bài này chưa có kết
          quả.
        </p>
      )}
      {message === undefined ? (
        <TestChips submission={submission} testCount={testCount} />
      ) : (
        <pre className="overflow-x-auto rounded-md bg-bad/15 p-3 font-mono text-xs whitespace-pre-wrap text-bad">
          {message}
        </pre>
      )}
    </div>
  );
}
