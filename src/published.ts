import type { DatabaseSync } from "node:sqlite";

// One row per verdict, with its appeal if any. The final verdict is the TA's when the
// verdict has a review item, else the pipeline's (docs/contract/get-submission.md, "After
// Publish"). Publish waits for every item, so no unsure is left after it.
const VERDICTS = `
  SELECT c.code, c.text, c.deduction, COALESCE(r.final_evidence, v.evidence) AS evidence,
         v.submission_id, s.lab_id, s.student_id, s.judge_result, l.class_id,
         a.id AS appeal_id, a.reason, a.status, a.created_at,
         a.decision_reason, a.decided_by, a.decided_at
    FROM verdicts v
    JOIN submissions s ON s.id = v.submission_id
    JOIN labs l ON l.id = s.lab_id
    JOIN lab_constraints c ON c.id = v.constraint_id
    LEFT JOIN review_items r ON r.verdict_id = v.id
    LEFT JOIN appeals a ON a.verdict_id = v.id`;

interface VerdictRow {
  code: string;
  text: string;
  deduction: number;
  evidence: string;
  submission_id: string;
  lab_id: string;
  student_id: string;
  judge_result: string | null;
  class_id: string;
  appeal_id: number | null;
  reason: string;
  status: "pending" | "accepted" | "rejected";
  created_at: string;
  decision_reason: string | null;
  decided_by: string | null;
  decided_at: string | null;
}

export type AppealRow = VerdictRow & { appeal_id: number };

/** The appeal object of docs/contract/create-appeal.md. */
export function appealView(row: AppealRow) {
  return {
    id: row.appeal_id,
    submissionId: row.submission_id,
    labId: row.lab_id,
    studentId: row.student_id,
    constraintCode: row.code,
    deduction: row.deduction,
    reason: row.reason,
    status: row.status,
    createdAt: row.created_at,
    decision:
      row.status === "pending"
        ? null
        : {
            reason: row.decision_reason,
            decidedBy: row.decided_by,
            decidedAt: row.decided_at,
          },
  };
}

export function findAppeal(db: DatabaseSync, id: number) {
  return db.prepare(`${VERDICTS} WHERE a.id = ?`).get(id) as
    AppealRow | undefined;
}

export function findLabAppeals(db: DatabaseSync, labId: string) {
  return db
    .prepare(
      `${VERDICTS} WHERE s.lab_id = ? AND a.id IS NOT NULL ORDER BY a.created_at, a.id`,
    )
    .all(labId) as unknown as AppealRow[];
}

// null until the lab is published (FAQ-08). Only an accepted submission starts at 10 and
// has its constraints counted (FAQ-04); the mark never goes below 0 (FAQ-11).
export function publishedBlock(
  db: DatabaseSync,
  submission: { id: string; lab_id: string; judge_result: string | null },
) {
  const publication = db
    .prepare("SELECT published_at FROM publications WHERE lab_id = ?")
    .get(submission.lab_id) as { published_at: string } | undefined;
  if (!publication) return null;
  const accepted = submission.judge_result === "accepted";
  const rows = accepted
    ? (db
        .prepare(
          `${VERDICTS}
            WHERE v.submission_id = ? AND COALESCE(r.final_verdict, v.verdict) = 'violation'
            ORDER BY c.id`,
        )
        .all(submission.id) as unknown as VerdictRow[])
    : [];
  const deductions = rows.map((d) => ({
    constraintCode: d.code,
    text: d.text,
    deduction: d.deduction,
    evidence: JSON.parse(d.evidence) as unknown,
    removed: d.status === "accepted",
    appeal: d.appeal_id === null ? null : appealView(d as AppealRow),
  }));
  const baseMark = accepted ? 10 : 0;
  const lost = deductions
    .filter((d) => !d.removed)
    .reduce((sum, d) => sum + d.deduction, 0);
  return {
    publishedAt: publication.published_at,
    appealDeadline: new Date(
      new Date(publication.published_at).getTime() + 7 * 24 * 60 * 60 * 1000,
    ).toISOString(),
    baseMark,
    mark: Math.max(0, baseMark - lost),
    deductions,
  };
}
