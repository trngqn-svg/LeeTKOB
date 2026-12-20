import type { DatabaseSync } from "node:sqlite";
import type { FastifyInstance } from "fastify";
import { authenticate, isMember } from "../auth.ts";
import { sendProblem } from "../problems.ts";
import {
  appealView,
  findAppeal,
  findLabAppeals,
  publishedBlock,
  type AppealRow,
} from "../published.ts";
import { escapePointer, type FieldError } from "./publish.ts";

const APPEAL_BODY_LIMIT = 16 * 1024;
const STATUSES: unknown[] = ["pending", "accepted", "rejected"];

/** The rules both bodies share: an object, no unknown field, a reason with some text. */
function readBody(body: unknown, allowed: string[], reasonMax: number) {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    const errors: FieldError[] = [
      { pointer: "", message: "Body must be a JSON object." },
    ];
    return { fields: null, errors };
  }
  const fields = body as Record<string, unknown>;
  const errors: FieldError[] = Object.keys(fields)
    .filter((k) => !allowed.includes(k))
    .map((k) => ({
      pointer: `/${escapePointer(k)}`,
      message: "Unknown field.",
    }));
  const { reason } = fields;
  if (
    typeof reason !== "string" ||
    reason.trim() === "" ||
    reason.length > reasonMax
  ) {
    errors.push({
      pointer: "/reason",
      message: `Required: 1 to ${reasonMax} characters, not only whitespace (FAQ-13).`,
    });
  }
  return { fields, errors };
}

// docs/contract/create-appeal.md, list-lab-appeals.md and appeal-decision.md.
export function registerAppeals(
  app: FastifyInstance,
  db: DatabaseSync,
  now: () => Date,
) {
  const findSubmission = db.prepare(
    "SELECT id, lab_id, student_id, judge_result FROM submissions WHERE id = ?",
  );
  const insertAppeal = db.prepare(`
    INSERT INTO appeals (verdict_id, reason, created_at)
    SELECT v.id, ?, ?
      FROM verdicts v JOIN lab_constraints c ON c.id = v.constraint_id
     WHERE v.submission_id = ? AND c.code = ?`);

  app.post<{ Params: { submissionId: string } }>(
    "/submissions/:submissionId/appeals",
    { bodyLimit: APPEAL_BODY_LIMIT },
    (request, reply) => {
      const { submissionId } = request.params;
      const instance = `/submissions/${submissionId}/appeals`;
      const at = now();

      const user = authenticate(db, request.headers.authorization, at);
      if (!user) {
        return sendProblem(
          reply,
          "unauthenticated",
          instance,
          "Send a valid Bearer token.",
        );
      }
      if (user.role !== "student") {
        return sendProblem(
          reply,
          "role-not-allowed",
          instance,
          "Only a student appeals a deduction.",
          { requiredRole: "student" },
        );
      }
      const submission = findSubmission.get(submissionId) as
        | {
            id: string;
            lab_id: string;
            student_id: string;
            judge_result: string | null;
          }
        | undefined;
      // Same answer for every cause: ids of other students' submissions must not leak.
      if (!submission || submission.student_id !== user.id) {
        return sendProblem(
          reply,
          "submission-not-found",
          instance,
          "No submission with this id is yours to appeal.",
        );
      }

      // The check for an existing appeal and the insert in one transaction, so two
      // requests cannot both appeal the same deduction.
      db.exec("BEGIN IMMEDIATE");
      let appeal: ReturnType<typeof appealView>;
      try {
        const published = publishedBlock(db, submission);
        if (!published) {
          db.exec("ROLLBACK");
          return sendProblem(
            reply,
            "lab-not-published",
            instance,
            "There is no deduction to appeal before the marks are published (FAQ-13).",
          );
        }
        const { publishedAt, appealDeadline, deductions } = published;
        if (at.getTime() >= new Date(appealDeadline).getTime()) {
          db.exec("ROLLBACK");
          return sendProblem(
            reply,
            "appeal-window-closed",
            instance,
            "A deduction can be appealed within 7 days of Publish (FAQ-13).",
            { publishedAt, appealDeadline },
          );
        }

        const { fields, errors } = readBody(
          request.body,
          ["constraintCode", "reason"],
          2000,
        );
        const deduction = deductions.find(
          (d) => d.constraintCode === fields?.constraintCode,
        );
        if (fields && !deduction) {
          errors.push({
            pointer: "/constraintCode",
            message: "Required: the code of a deduction of this submission.",
          });
        }
        if (errors.length > 0 || !fields || !deduction) {
          db.exec("ROLLBACK");
          return sendProblem(
            reply,
            "validation-failed",
            instance,
            "The body breaks the rules of the contract.",
            { errors },
          );
        }
        if (deduction.appeal) {
          db.exec("ROLLBACK");
          return sendProblem(
            reply,
            "appeal-exists",
            instance,
            "Each deduction is appealed once (FAQ-14).",
            { appeal: deduction.appeal },
          );
        }
        const { lastInsertRowid } = insertAppeal.run(
          fields.reason as string,
          at.toISOString(),
          submission.id,
          deduction.constraintCode,
        );
        appeal = appealView(findAppeal(db, Number(lastInsertRowid))!);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
      return reply
        .code(201)
        .header("location", `/submissions/${submission.id}`)
        .send(appeal);
    },
  );

  const findLab = db.prepare("SELECT class_id FROM labs WHERE id = ?");

  app.get<{
    Params: { labId: string };
    Querystring: Record<string, unknown>;
  }>("/labs/:labId/appeals", (request, reply) => {
    const { labId } = request.params;
    const instance = `/labs/${labId}/appeals`;

    const user = authenticate(db, request.headers.authorization, now());
    if (!user) {
      return sendProblem(
        reply,
        "unauthenticated",
        instance,
        "Send a valid Bearer token.",
      );
    }
    if (user.role !== "ta") {
      return sendProblem(
        reply,
        "role-not-allowed",
        instance,
        "Only a TA lists the appeals of a lab.",
        { requiredRole: "ta" },
      );
    }
    const lab = findLab.get(labId) as { class_id: string } | undefined;
    // Same answer for "no such lab" and "not your class": ids of other classes must not leak.
    if (!lab || !isMember(db, user.id, lab.class_id)) {
      return sendProblem(
        reply,
        "lab-not-found",
        instance,
        "No lab with this id is in your classes.",
      );
    }
    // Fastify turns a repeated parameter into an array, which is no status.
    const { status, ...others } = request.query;
    if (
      Object.keys(others).length > 0 ||
      (status !== undefined && !STATUSES.includes(status))
    ) {
      return sendProblem(
        reply,
        "invalid-query",
        instance,
        "Only status=pending, accepted or rejected is allowed, once.",
      );
    }

    const rows = findLabAppeals(db, labId);
    return reply.header("cache-control", "private, no-store").send({
      appeals: rows
        .filter((a) => status === undefined || a.status === status)
        .map((a) => ({
          ...appealView(a),
          evidence: JSON.parse(a.evidence) as unknown,
        })),
      pendingCount: rows.filter((a) => a.status === "pending").length,
    });
  });

  const storeDecision = db.prepare(`
    UPDATE appeals SET status = ?, decision_reason = ?, decided_by = ?, decided_at = ?
     WHERE id = ? AND status = 'pending'`);

  app.post<{ Params: { appealId: string } }>(
    "/appeals/:appealId/decision",
    { bodyLimit: APPEAL_BODY_LIMIT },
    (request, reply) => {
      const { appealId } = request.params;
      const instance = `/appeals/${appealId}/decision`;
      const at = now();

      const user = authenticate(db, request.headers.authorization, at);
      if (!user) {
        return sendProblem(
          reply,
          "unauthenticated",
          instance,
          "Send a valid Bearer token.",
        );
      }
      if (user.role !== "ta") {
        return sendProblem(
          reply,
          "role-not-allowed",
          instance,
          "Only a TA decides an appeal.",
          { requiredRole: "ta" },
        );
      }
      const found = /^[1-9]\d*$/.test(appealId)
        ? findAppeal(db, Number(appealId))
        : undefined;
      // Same answer for "no such appeal" and "not your class": other classes must not leak.
      if (!found || !isMember(db, user.id, found.class_id)) {
        return sendProblem(
          reply,
          "appeal-not-found",
          instance,
          "No appeal with this id is in your classes.",
        );
      }

      const { fields, errors } = readBody(
        request.body,
        ["decision", "reason"],
        1000,
      );
      const decision = fields?.decision;
      if (fields && decision !== "accepted" && decision !== "rejected") {
        errors.push({
          pointer: "/decision",
          message: 'Required: "accepted" or "rejected".',
        });
      }
      if (errors.length > 0 || !fields) {
        return sendProblem(
          reply,
          "validation-failed",
          instance,
          "The body breaks the rules of the contract.",
          { errors },
        );
      }
      const reason = fields.reason as string;

      // The state check and the write in one transaction: an appeal is decided once.
      db.exec("BEGIN IMMEDIATE");
      let appeal: AppealRow;
      let mark: number;
      try {
        appeal = findAppeal(db, found.appeal_id)!;
        if (appeal.status === "pending") {
          storeDecision.run(
            decision as string,
            reason,
            user.id,
            at.toISOString(),
            appeal.appeal_id,
          );
          appeal = findAppeal(db, found.appeal_id)!;
        } else if (
          appeal.status !== decision ||
          appeal.decision_reason !== reason
        ) {
          db.exec("ROLLBACK");
          return sendProblem(
            reply,
            "appeal-already-decided",
            instance,
            "An appeal is decided once and never reopened (FAQ-14).",
            { appeal: appealView(appeal) },
          );
        }
        // An appeal exists only on a published lab, so the block is never null here.
        mark = publishedBlock(db, {
          id: appeal.submission_id,
          lab_id: appeal.lab_id,
          judge_result: appeal.judge_result,
        })!.mark;
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
      return reply.send({ appeal: appealView(appeal), mark });
    },
  );
}
