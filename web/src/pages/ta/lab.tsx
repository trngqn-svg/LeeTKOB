import { Link, useParams } from "react-router-dom";
import { LabStatement } from "../../components/lab-statement.tsx";
import { Pending } from "../../components/problem.tsx";
import { PublishButton } from "../../components/publish-button.tsx";
import { QueueStats } from "../../components/queue-stats.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Card, CardTitle } from "../../components/ui/card.tsx";
import { Pill } from "../../components/ui/pill.tsx";
import { Table, Td, Th, Tr } from "../../components/ui/table.tsx";
import { VERDICTS } from "../../components/verdict.tsx";
import { shortDate, shortId, submissionPill } from "../../lib/format.ts";
import type { Verdict } from "../../lib/types.ts";
import { useLabQueue } from "../../lib/use-lab-queue.ts";

/** The TA's verdict once decided, otherwise the pipeline's, marked as waiting. */
function VerdictCell({ verdict }: { verdict: Verdict }) {
  const final = verdict.reviewItem?.finalVerdict;
  const { tone, label } = VERDICTS[final ?? verdict.verdict];
  return (
    <Pill tone={tone}>
      {label}
      {verdict.reviewItem && (final ? " · TA" : " · chờ TA")}
    </Pill>
  );
}

export function TaLabPage() {
  const { labId = "" } = useParams();
  const { data, error, reload } = useLabQueue(labId);
  if (!data) return <Pending error={error} />;
  const { lab, queue } = data;
  return (
    <div className="mx-auto max-w-[1180px] space-y-4 p-6">
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-2xl font-bold">{lab.title}</h1>
        <div className="flex items-start gap-3">
          <Button asChild>
            <Link to={`/labs/${lab.id}/review`}>Mở hàng đợi review</Link>
          </Button>
          <PublishButton lab={lab} queue={queue} onDone={reload} />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <QueueStats queue={queue} />
      </div>

      <Card>
        <CardTitle>Bài nộp ({queue.submissions.length})</CardTitle>
        <Table>
          <thead>
            <tr>
              <Th>Bài nộp</Th>
              <Th>Sinh viên</Th>
              <Th>Nộp lúc</Th>
              <Th>Kết quả test</Th>
              {queue.constraints.map((constraint) => (
                <Th key={constraint.code} title={constraint.text}>
                  {constraint.code} (−{constraint.deduction})
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {queue.submissions.map((submission) => {
              const pill = submissionPill(submission);
              return (
                <Tr key={submission.submissionId}>
                  <Td>
                    <Link
                      to={`/submissions/${submission.submissionId}`}
                      className="font-mono hover:text-accent"
                    >
                      {shortId(submission.submissionId)}
                    </Link>
                  </Td>
                  <Td>{submission.studentName}</Td>
                  <Td className="text-muted">
                    {shortDate(submission.createdAt)}
                  </Td>
                  <Td>
                    <Pill tone={pill.tone}>{pill.label}</Pill>
                  </Td>
                  {queue.constraints.map((constraint) => {
                    const verdict = submission.verdicts.find(
                      (v) => v.constraintCode === constraint.code,
                    );
                    return (
                      <Td key={constraint.code}>
                        {verdict ? <VerdictCell verdict={verdict} /> : "–"}
                      </Td>
                    );
                  })}
                </Tr>
              );
            })}
          </tbody>
        </Table>
        {queue.submissions.length === 0 && (
          <p className="border-t p-4 text-muted">Chưa có bài nộp nào.</p>
        )}
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card className="p-6">
          <LabStatement lab={lab} />
        </Card>
        <Card>
          <CardTitle>Test (sinh viên không thấy)</CardTitle>
          <ul className="max-h-[480px] divide-y divide-border overflow-y-auto">
            {lab.tests?.map((test) => (
              <li
                key={test.position}
                className="grid grid-cols-2 gap-3 p-4 font-mono text-xs"
              >
                {[
                  [`Input ${test.position}`, test.input],
                  ["Output đúng", test.expectedOutput],
                ].map(([label, text]) => (
                  <div key={label} className="min-w-0">
                    <div className="mb-1 font-sans text-muted">{label}</div>
                    <pre className="max-h-40 overflow-auto rounded bg-bg p-2">
                      {text}
                    </pre>
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
