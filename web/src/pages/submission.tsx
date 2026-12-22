import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AppealPanel } from "../components/appeal-panel.tsx";
import { CodeView } from "../components/code-view.tsx";
import { ConstraintText, kindLabel } from "../components/constraint-text.tsx";
import { TestChips } from "../components/judge-pane.tsx";
import { Pending, Problem } from "../components/problem.tsx";
import { Card, CardTitle } from "../components/ui/card.tsx";
import { Pill } from "../components/ui/pill.tsx";
import { isFinal, shortDate, shortId, submissionPill } from "../lib/format.ts";
import { useSession, useUser } from "../lib/session.tsx";
import type { Submission } from "../lib/types.ts";
import { useResource } from "../lib/use-resource.ts";

/** How soon to look again: judging, then Publish, then the TA's answer to an appeal. */
function pollMs({ status, published }: Submission): number | null {
  if (!isFinal(status)) return 1500;
  if (!published) return 5000;
  return published.deductions.some((d) => d.appeal?.status === "pending")
    ? 5000
    : null;
}

/** One submission: the published mark, each deduction with its evidence, the code, the appeals. */
export function SubmissionPage() {
  const { submissionId = "" } = useParams();
  const { api } = useSession();
  const isStudent = useUser().role === "student";
  const submission = useResource(
    `submission/${submissionId}`,
    (signal) => api.submission(submissionId, signal),
    pollMs,
  );
  const labId = submission.data?.labId ?? null;
  const lab = useResource(`lab-of/${labId ?? ""}`, async (signal) =>
    labId === null ? null : api.lab(labId, signal),
  );
  const [reveal, setReveal] = useState<{ line: number } | null>(null);

  if (!submission.data && submission.error && isStudent) {
    // The server decides who may appeal, so the form stays and shows its answer.
    return (
      <div className="mx-auto grid max-w-[1180px] items-start gap-4 p-6 lg:grid-cols-[1fr_340px]">
        <Problem error={submission.error} />
        <AppealPanel
          submissionId={submissionId}
          published={null}
          constraints={[]}
          onChange={submission.reload}
        />
      </div>
    );
  }
  if (!submission.data || !lab.data) {
    return <Pending error={submission.error ?? lab.error} />;
  }

  const { data } = submission;
  const { published } = data;
  const pill = submissionPill(data);
  const tests = data.judgeDetail?.tests ?? [];
  const passed = tests.filter((test) => test.result === "passed").length;
  const deductions = new Map(
    published?.deductions.map((d) => [d.constraintCode, d]),
  );
  const evidence = [...deductions.values()].flatMap((d) =>
    d.evidence.map((e) => e.line),
  );

  return (
    <div className="mx-auto grid max-w-[1180px] items-start gap-4 p-6 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-4">
        <nav className="text-muted">
          <Link to="/" className="hover:text-text">
            Lab
          </Link>
          {" / "}
          <Link to={`/labs/${data.labId}`} className="hover:text-text">
            {lab.data.title}
          </Link>
          {" / "}Bài nộp {shortId(data.id)}
        </nav>

        <Card className="flex flex-wrap items-center gap-8 p-6">
          <div>
            <div className="text-muted">Điểm đã công bố</div>
            <div className="text-5xl font-bold text-warn">
              {published ? published.mark : "–"}{" "}
              <span className="text-2xl text-muted">/ 10</span>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <Pill tone={pill.tone}>{pill.label}</Pill>
              {published ? (
                <Pill tone="info">
                  Đã công bố {shortDate(published.publishedAt)}
                </Pill>
              ) : (
                <Pill>Chưa công bố</Pill>
              )}
            </div>
            <div className="text-muted">
              {passed}/{lab.data.testCount} test đúng · nộp{" "}
              {shortDate(data.createdAt)}
            </div>
          </div>
        </Card>

        <Card>
          <CardTitle>Ràng buộc và điểm trừ</CardTitle>
          {!published ? (
            <p className="p-4 text-muted">
              Điểm trừ và dòng bằng chứng chỉ hiện sau khi TA công bố lab.
            </p>
          ) : data.judgeResult !== "accepted" ? (
            <p className="p-4 text-muted">
              Bài không Accepted nên được 0 điểm và không xét ràng buộc.
            </p>
          ) : lab.data.constraints.length === 0 ? (
            <p className="p-4 text-muted">Lab này không có ràng buộc.</p>
          ) : (
            <ul className="divide-y divide-border">
              {lab.data.constraints.map((constraint) => {
                const deduction = deductions.get(constraint.code);
                const counts = deduction && !deduction.removed;
                return (
                  <li key={constraint.code} className="flex gap-4 p-4">
                    <strong
                      className={`w-8 shrink-0 font-mono ${counts ? "text-bad" : "text-ok"}`}
                    >
                      {counts ? `−${deduction.deduction}` : "0"}
                    </strong>
                    <div className="min-w-0 flex-1 space-y-2">
                      <div>
                        <strong>
                          <ConstraintText text={constraint.text} />
                        </strong>
                        <span className="text-muted">
                          {" · "}
                          {kindLabel(constraint.kind)}
                          {" · "}
                          {counts
                            ? "vi phạm"
                            : deduction
                              ? `đã bỏ điểm trừ −${deduction.deduction} sau phúc khảo`
                              : "đạt"}
                        </span>
                      </div>
                      {deduction?.evidence.map((e) => (
                        <button
                          key={e.line}
                          type="button"
                          title="Tới dòng này trong code"
                          className="block w-full overflow-x-auto rounded-md bg-bad/15 px-3 py-1.5 text-left font-mono text-xs whitespace-pre text-bad"
                          onClick={() => setReveal({ line: e.line })}
                        >
                          {e.line} │ {e.text}
                        </button>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="space-y-3 p-4">
          <h2 className="font-semibold">Kết quả test</h2>
          {data.judgeDetail?.compilerMessage === undefined ? (
            <TestChips submission={data} testCount={lab.data.testCount} />
          ) : (
            <pre className="overflow-x-auto font-mono text-xs whitespace-pre-wrap text-bad">
              {data.judgeDetail.compilerMessage}
            </pre>
          )}
        </Card>

        <Card className="overflow-hidden">
          <CardTitle>Code đã nộp</CardTitle>
          <div className="h-[420px]">
            <CodeView
              label="Code đã nộp"
              value={data.sourceCode}
              highlight={evidence}
              reveal={reveal}
            />
          </div>
        </Card>
      </div>

      {isStudent ? (
        <AppealPanel
          submissionId={data.id}
          published={published}
          constraints={lab.data.constraints}
          onChange={submission.reload}
        />
      ) : (
        <Card className="space-y-2 p-4">
          <Link
            to={`/labs/${data.labId}/review`}
            className="block text-info hover:underline"
          >
            Hàng đợi review của lab
          </Link>
          <Link
            to={`/labs/${data.labId}/appeals`}
            className="block text-info hover:underline"
          >
            Phúc khảo của lab
          </Link>
        </Card>
      )}
    </div>
  );
}
