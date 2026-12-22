import { useState } from "react";
import { toast } from "sonner";
import { ApiError } from "../lib/api.ts";
import { shortDate } from "../lib/format.ts";
import { useSession } from "../lib/session.tsx";
import type { Appeal, Constraint, Published } from "../lib/types.ts";
import { ConstraintText } from "./constraint-text.tsx";
import { Problem, toastProblem } from "./problem.tsx";
import { Button } from "./ui/button.tsx";
import { Card, CardTitle } from "./ui/card.tsx";
import { Field, Input, Select, Textarea } from "./ui/field.tsx";

/** What the student said, then who decided, when and why. */
export function AppealHistory({
  appeal,
  who,
}: {
  appeal: Appeal;
  who: string;
}) {
  const { decision } = appeal;
  const accepted = appeal.status === "accepted";
  return (
    <ol className="space-y-3">
      <li>
        <div className="font-semibold">
          <span className="text-muted">●</span> {who} gửi phúc khảo ·{" "}
          {appeal.constraintCode}
        </div>
        <div className="text-xs text-muted">{shortDate(appeal.createdAt)}</div>
        <p className="mt-1 break-words whitespace-pre-wrap">{appeal.reason}</p>
      </li>
      {decision ? (
        <li>
          <div className={`font-semibold ${accepted ? "text-ok" : "text-bad"}`}>
            ● {accepted ? "Được chấp nhận" : "Bị từ chối"}
          </div>
          <div className="text-xs text-muted">
            TA {decision.decidedBy} · {shortDate(decision.decidedAt)}
          </div>
          <p
            className={`mt-1 rounded-md px-3 py-2 break-words whitespace-pre-wrap ${accepted ? "bg-ok/15" : "bg-bad/15"}`}
          >
            Lý do: {decision.reason}
          </p>
        </li>
      ) : (
        <li className="font-semibold text-warn">● Đang chờ TA xem xét</li>
      )}
    </ol>
  );
}

/**
 * The student's appeals of one submission and the form for a new one. The form does not
 * hide when an appeal would be refused (before Publish, a second one, someone else's
 * submission): the server decides, and its answer shows under the form.
 */
export function AppealPanel({
  submissionId,
  published,
  constraints,
  onChange,
}: {
  submissionId: string;
  published: Published | null;
  constraints: Constraint[];
  onChange: () => void;
}) {
  const { api } = useSession();
  const options = published
    ? published.deductions.map((d) => ({
        code: d.constraintCode,
        text: d.text,
      }))
    : constraints;
  const [chosen, setChosen] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  // The options change when the lab is published: keep the choice only if it still exists.
  const code =
    options.length === 0 || options.some((option) => option.code === chosen)
      ? chosen
      : (options[0]?.code ?? "");
  const text = options.find((option) => option.code === code)?.text;
  const appeals = (published?.deductions ?? []).flatMap((d) => d.appeal ?? []);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await api.appeal(submissionId, code, reason);
      setReason("");
      toast.success("Đã gửi phúc khảo.");
      onChange();
    } catch (thrown) {
      toastProblem(thrown);
      if (thrown instanceof ApiError) setError(thrown);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardTitle>Phúc khảo</CardTitle>
      {appeals.length > 0 && (
        <div className="space-y-5 border-b p-4">
          {appeals.map((appeal) => (
            <AppealHistory key={appeal.id} appeal={appeal} who="Bạn" />
          ))}
        </div>
      )}
      {published && published.deductions.length === 0 ? (
        <p className="p-4 text-muted">
          Bài này không có điểm trừ nào để phúc khảo.
        </p>
      ) : (
        <form
          className="space-y-3 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <p className="text-xs text-muted">
            {published
              ? `Mỗi điểm trừ được phúc khảo một lần, trước ${shortDate(published.appealDeadline)}.`
              : "Phúc khảo được nhận sau khi lab công bố, mỗi điểm trừ một lần."}
          </p>
          <Field label="Ràng buộc">
            {options.length > 0 ? (
              <Select
                value={code}
                onChange={(event) => setChosen(event.target.value)}
              >
                {options.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.code} – {option.text}
                  </option>
                ))}
              </Select>
            ) : (
              <Input
                placeholder="C1"
                required
                value={chosen}
                onChange={(event) => setChosen(event.target.value)}
              />
            )}
          </Field>
          {text && (
            <p className="text-xs text-muted">
              <ConstraintText text={text} />
            </p>
          )}
          <Field label="Lý do phúc khảo">
            <Textarea
              required
              maxLength={2000}
              placeholder="Vì sao code không vi phạm ràng buộc này?"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <div className="text-right">
            <Button type="submit" variant="accent" disabled={busy}>
              Gửi phúc khảo
            </Button>
          </div>
          {error && <Problem error={error} />}
        </form>
      )}
    </Card>
  );
}
