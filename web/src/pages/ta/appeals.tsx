import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AppealHistory } from "../../components/appeal-panel.tsx";
import { ConstraintText } from "../../components/constraint-text.tsx";
import { Pending, toastProblem } from "../../components/problem.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Card } from "../../components/ui/card.tsx";
import { Field, Textarea } from "../../components/ui/field.tsx";
import { shortId } from "../../lib/format.ts";
import { useSession } from "../../lib/session.tsx";
import type { AppealList } from "../../lib/types.ts";
import { APPEAL_DECIDED, useResource } from "../../lib/use-resource.ts";

export function AppealsPage() {
  const { labId = "" } = useParams();
  const { api } = useSession();
  const { data, error, reload } = useResource(
    `appeals/${labId}`,
    async (signal) => {
      // The appeals carry student ids; the names are in the review queue.
      const [lab, list, queue] = await Promise.all([
        api.lab(labId, signal),
        api.appeals(labId, signal),
        api.reviewQueue(labId, signal),
      ]);
      return {
        lab,
        list,
        names: new Map(
          queue.submissions.map((s) => [s.studentId, s.studentName]),
        ),
      };
    },
    () => 10_000,
  );
  if (!data) return <Pending error={error} />;
  const { lab, list, names } = data;
  // The ones that wait come first; the server already sorts by time.
  const appeals = [
    ...list.appeals.filter((a) => a.status === "pending"),
    ...list.appeals.filter((a) => a.status !== "pending"),
  ];
  return (
    <div className="mx-auto max-w-[1080px] space-y-4 p-6">
      <div>
        <p className="text-muted">{lab.title}</p>
        <h1 className="text-2xl font-bold">
          Phúc khảo ({list.pendingCount} đang chờ)
        </h1>
      </div>
      {appeals.length === 0 && (
        <Card className="p-4 text-muted">
          {lab.status === "open"
            ? "Lab chưa công bố nên chưa nhận phúc khảo."
            : "Chưa có phúc khảo nào."}
        </Card>
      )}
      {appeals.map((appeal) => (
        <AppealCard
          key={appeal.id}
          appeal={appeal}
          student={names.get(appeal.studentId) ?? appeal.studentId}
          constraintText={
            lab.constraints.find((c) => c.code === appeal.constraintCode)
              ?.text ?? appeal.constraintCode
          }
          onDecided={reload}
        />
      ))}
    </div>
  );
}

function AppealCard({
  appeal,
  student,
  constraintText,
  onDecided,
}: {
  appeal: AppealList["appeals"][number];
  student: string;
  constraintText: string;
  onDecided: () => void;
}) {
  const { api } = useSession();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function decide(decision: "accepted" | "rejected") {
    setBusy(true);
    try {
      const { mark } = await api.decideAppeal(appeal.id, decision, reason);
      toast.success(`Đã lưu. Điểm của bài bây giờ là ${mark} / 10.`);
    } catch (error) {
      toastProblem(error);
    } finally {
      setBusy(false);
      onDecided();
      window.dispatchEvent(new Event(APPEAL_DECIDED));
    }
  }

  const noReason = reason.trim() === "";
  return (
    <Card className="grid gap-6 p-4 md:grid-cols-2">
      <div className="min-w-0 space-y-3">
        <div>
          <Link
            to={`/submissions/${appeal.submissionId}`}
            className="font-mono text-info hover:underline"
          >
            Bài {shortId(appeal.submissionId)}
          </Link>{" "}
          <strong className="text-bad">−{appeal.deduction}</strong>{" "}
          <ConstraintText text={constraintText} />
        </div>
        {appeal.evidence.map((e) => (
          <pre
            key={e.line}
            className="overflow-x-auto rounded-md bg-bad/15 px-3 py-1.5 font-mono text-xs text-bad"
          >
            {e.line} │ {e.text}
          </pre>
        ))}
        <AppealHistory appeal={appeal} who={student} />
      </div>
      {appeal.status === "pending" && (
        <div className="space-y-3">
          <Field label="Lý do của TA (bắt buộc, sinh viên sẽ thấy)">
            <Textarea
              rows={4}
              maxLength={1000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button
              className="bg-bad/15 text-bad enabled:hover:bg-bad/25"
              disabled={busy || noReason}
              onClick={() => void decide("rejected")}
            >
              Từ chối
            </Button>
            <Button
              className="bg-ok/15 text-ok enabled:hover:bg-ok/25"
              disabled={busy || noReason}
              onClick={() => void decide("accepted")}
            >
              Chấp nhận, trả {appeal.deduction} điểm
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
