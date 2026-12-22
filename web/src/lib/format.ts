import type { JudgeResult, SubmissionStatus, TestResult } from "./types.ts";

export type Tone = "ok" | "bad" | "warn" | "info" | "neutral";

const two = (n: number) => String(n).padStart(2, "0");

/** "20/12 23:59" in the reader's time zone. */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** The last characters of an opaque id, enough to tell two rows apart. */
export const shortId = (id: string) =>
  `#${id.replace(/^sub-/, "").slice(0, 6)}`;

const RESULTS: Record<JudgeResult | TestResult, string> = {
  accepted: "Accepted",
  passed: "Đúng",
  compile_error: "Lỗi biên dịch",
  wrong_answer: "Sai kết quả",
  runtime_error: "Lỗi khi chạy",
  time_limit: "Quá thời gian",
  memory_limit: "Quá bộ nhớ",
};

export const resultLabel = (result: JudgeResult | TestResult) =>
  RESULTS[result];

export function submissionPill(submission: {
  status: SubmissionStatus;
  judgeResult: JudgeResult | null;
}): { tone: Tone; label: string } {
  switch (submission.status) {
    case "queued":
      return { tone: "warn", label: "Đang chờ" };
    case "running":
      return { tone: "warn", label: "Đang chạy" };
    case "failed":
      return { tone: "bad", label: "Lỗi hệ thống" };
    case "judged":
      return submission.judgeResult === null
        ? { tone: "neutral", label: "Đã chấm" }
        : {
            tone: submission.judgeResult === "accepted" ? "ok" : "bad",
            label: resultLabel(submission.judgeResult),
          };
  }
}

export const isFinal = (status: SubmissionStatus) =>
  status === "judged" || status === "failed";
