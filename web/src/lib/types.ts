// The shapes the API answers, copied from docs/contract/. The contract wins over this file.

export type Role = "admin" | "ta" | "student";
export type SubmissionStatus = "queued" | "running" | "judged" | "failed";
export type TestResult =
  "passed" | "wrong_answer" | "runtime_error" | "time_limit" | "memory_limit";
export type JudgeResult =
  "accepted" | "compile_error" | Exclude<TestResult, "passed">;
export type LabStatus = "open" | "published";
export type ConstraintKind = "ban_list" | "semantic";

export interface User {
  id: string;
  email: string;
  displayName: string;
  role: Role;
}

/** An account as the admin sees it (docs/contract/list-users.md). */
export interface Account extends User {
  createdAt: string;
  classes: ClassSummary[];
}

export interface NewAccount {
  email: string;
  displayName: string;
  role: "ta" | "student";
  password: string;
}

export interface LoginAnswer {
  token: string;
  tokenType: "Bearer";
  expiresAt: string;
  user: User;
}

export interface ClassSummary {
  id: string;
  name: string;
}

export interface LabSummary {
  id: string;
  title: string;
  status: LabStatus;
  deadline: string | null;
  publishedAt: string | null;
  createdAt: string;
}

export interface Constraint {
  code: string;
  text: string;
  kind: ConstraintKind;
  bannedNames: string[];
  deduction: number;
}

export interface Lab extends LabSummary {
  classId: string;
  statementMd: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  constraints: Constraint[];
  createdBy: string;
  testCount: number;
  tests?: { position: number; input: string; expectedOutput: string }[];
}

export interface NewLab {
  title: string;
  statementMd: string;
  deadline: string | null;
  timeLimitMs: number;
  memoryLimitMb: number;
  tests: { input: string; expectedOutput: string }[];
  constraints: { text: string; deduction: number }[];
}

export interface SubmissionSummary {
  id: string;
  studentId: string;
  status: SubmissionStatus;
  judgeResult: JudgeResult | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface Evidence {
  line: number;
  text: string;
}

export interface Appeal {
  id: number;
  submissionId: string;
  labId: string;
  studentId: string;
  constraintCode: string;
  deduction: number;
  reason: string;
  status: "pending" | "accepted" | "rejected";
  createdAt: string;
  decision: { reason: string; decidedBy: string; decidedAt: string } | null;
}

export interface Deduction {
  constraintCode: string;
  text: string;
  deduction: number;
  evidence: Evidence[];
  removed: boolean;
  appeal: Appeal | null;
}

export interface Published {
  publishedAt: string;
  appealDeadline: string;
  baseMark: number;
  mark: number;
  deductions: Deduction[];
}

export interface Submission extends SubmissionSummary {
  labId: string;
  judgeDetail: {
    compilerMessage?: string;
    tests?: { position: number; result: TestResult; timeMs: number }[];
  } | null;
  sourceCode: string;
  startedAt: string | null;
  published: Published | null;
}

export interface SubmitAnswer {
  submissionId: string;
  labId: string;
  status: "queued";
  createdAt: string;
  notice: string;
}

export interface ReviewItem {
  id: number;
  reason: "violation" | "unsure" | "sample";
  status: "pending" | "reviewed";
  finalVerdict: "pass" | "violation" | null;
  finalEvidence: Evidence[] | null;
  note: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

export interface Verdict {
  constraintCode: string;
  deduction: number;
  verdict: "pass" | "violation" | "unsure";
  decidedBy: "hard_rule" | "model" | "fallback";
  reasonCode: string | null;
  evidence: Evidence[];
  reviewItem: ReviewItem | null;
}

export interface QueueSubmission {
  submissionId: string;
  studentId: string;
  studentName: string;
  status: SubmissionStatus;
  judgeResult: JudgeResult | null;
  createdAt: string;
  verdicts: Verdict[];
}

export interface ReviewQueue {
  labId: string;
  labStatus: LabStatus;
  summary: {
    submissions: number;
    pendingReviews: number;
    unjudgedSubmissions: number;
    failedSubmissions: number;
  };
  constraints: Omit<Constraint, "bannedNames">[];
  submissions: QueueSubmission[];
}

export interface Publication {
  labId: string;
  status: "published";
  publishedAt: string;
  publishedBy: string;
  marksPublished: number;
  note: string | null;
}

export interface AppealList {
  appeals: (Appeal & { evidence: Evidence[] })[];
  pendingCount: number;
}
