import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { CodeView } from "../../components/code-view.tsx";
import { ConstraintText } from "../../components/constraint-text.tsx";
import { Pending, Problem, toastProblem } from "../../components/problem.tsx";
import { PublishButton } from "../../components/publish-button.tsx";
import { QueueStats } from "../../components/queue-stats.tsx";
import { SplitGroup, SplitHandle, SplitPane } from "../../components/split.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Field, Input, Textarea } from "../../components/ui/field.tsx";
import { Pill } from "../../components/ui/pill.tsx";
import { DECIDERS, REASONS, VERDICTS } from "../../components/verdict.tsx";
import { cn } from "../../lib/cn.ts";
import { shortDate, shortId } from "../../lib/format.ts";
import {
  nextPending,
  queueEntries,
  type QueueEntry,
} from "../../lib/review.ts";
import { useSession } from "../../lib/session.tsx";
import { evidenceAt, parseLineList } from "../../lib/source.ts";
import { useLabQueue } from "../../lib/use-lab-queue.ts";
import { useResource } from "../../lib/use-resource.ts";

type Filter = "all" | "violation" | "unsure" | "sample";
const FILTERS: [Filter, string][] = [
  ["all", "Tất cả"],
  ["violation", "Vi phạm"],
  ["unsure", "Không chắc"],
  ["sample", "Mẫu pass"],
];

export function ReviewPage() {
  const { labId = "" } = useParams();
  const { data, error, reload } = useLabQueue(labId);
  const [filter, setFilter] = useState<Filter>("all");
  const [chosen, setChosen] = useState<number | null>(null);

  const all = data ? queueEntries(data.queue) : [];
  const shown = all.filter(
    (entry) => filter === "all" || entry.item.reason === filter,
  );
  const current =
    shown.find((entry) => entry.item.id === chosen) ??
    shown.find((entry) => entry.item.status === "pending") ??
    shown[0] ??
    null;

  // J and K move in the list, unless the TA is typing.
  const order = shown.map((entry) => entry.item.id).join(",");
  const currentId = current?.item.id;
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (target.closest("input, textarea, select, [role=dialog]")) return;
      const step = { j: 1, k: -1 }[event.key.toLowerCase()];
      if (step === undefined) return;
      const ids = order.split(",").map(Number);
      const next = ids[ids.indexOf(currentId ?? -1) + step];
      if (next !== undefined) setChosen(next);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [order, currentId]);

  if (!data) return <Pending error={error} />;
  return (
    <div className="flex h-full flex-col gap-2 p-2">
      <div className="flex flex-wrap items-start gap-2">
        <QueueStats queue={data.queue} />
        <div className="ml-auto min-w-56 pt-1 text-right">
          <PublishButton lab={data.lab} queue={data.queue} onDone={reload} />
        </div>
      </div>
      {error && <Problem error={error} />}
      <div className="min-h-0 flex-1">
        <SplitGroup orientation="horizontal">
          <SplitPane defaultSize="20" minSize="14">
            <div className="flex flex-wrap gap-1 border-b p-2">
              {FILTERS.map(([value, label]) => (
                <Button
                  key={value}
                  variant={filter === value ? "secondary" : "ghost"}
                  className="h-6 px-2 text-xs"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {label}{" "}
                  {value === "all"
                    ? all.length
                    : all.filter((entry) => entry.item.reason === value).length}
                </Button>
              ))}
            </div>
            <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
              {shown.map((entry) => (
                <li key={entry.item.id}>
                  <EntryButton
                    entry={entry}
                    active={entry === current}
                    onClick={() => setChosen(entry.item.id)}
                  />
                </li>
              ))}
              {shown.length === 0 && (
                <li className="p-2 text-muted">Không có mục nào.</li>
              )}
            </ul>
          </SplitPane>
          <SplitHandle />
          {current ? (
            <EntryPanes
              // A new item starts with its own evidence and an empty decision.
              key={current.item.id}
              entry={current}
              readOnly={data.queue.labStatus === "published"}
              onDecided={() => {
                setChosen(nextPending(shown, current.item.id));
                reload();
              }}
              onStale={reload}
            />
          ) : (
            <SplitPane defaultSize="80" className="p-6 text-muted">
              Chưa có mục nào cần TA quyết định.
            </SplitPane>
          )}
        </SplitGroup>
      </div>
    </div>
  );
}

function EntryButton({
  entry: { item, submission, constraint },
  active,
  onClick,
}: {
  entry: QueueEntry;
  active: boolean;
  onClick: () => void;
}) {
  const reason = REASONS[item.reason];
  return (
    <button
      type="button"
      aria-current={active}
      className={cn(
        "w-full rounded-md px-3 py-2 text-left hover:bg-panel-hover",
        active && "bg-panel-hover",
        item.status === "reviewed" && "opacity-60",
      )}
      onClick={onClick}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="font-mono">{shortId(submission.submissionId)}</span>
        {item.finalVerdict ? (
          <Pill tone={VERDICTS[item.finalVerdict].tone}>
            Đã quyết: {VERDICTS[item.finalVerdict].label}
          </Pill>
        ) : (
          <Pill tone={reason.tone}>{reason.label}</Pill>
        )}
      </span>
      <span className="mt-0.5 block truncate text-xs text-muted">
        {submission.studentName} · {constraint.code} {constraint.text}
      </span>
    </button>
  );
}

/** The code with the evidence in the middle, the decision on the right. */
function EntryPanes({
  entry: { item, verdict, submission, constraint },
  readOnly,
  onDecided,
  onStale,
}: {
  entry: QueueEntry;
  readOnly: boolean;
  onDecided: () => void;
  onStale: () => void;
}) {
  const { api } = useSession();
  const { submissionId } = submission;
  const source = useResource(`source/${submissionId}`, (signal) =>
    api.submission(submissionId, signal),
  );
  const [lines, setLines] = useState(() =>
    verdict.evidence.map((e) => e.line).join(", "),
  );
  // Nothing is chosen for the TA, whatever the pipeline said: the TA decides.
  const [final, setFinal] = useState<"pass" | "violation" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const firstLine = (item.finalEvidence ?? verdict.evidence)[0]?.line;
  const [reveal] = useState(() =>
    firstLine === undefined ? null : { line: firstLine },
  );

  const editable = !readOnly && item.status === "pending";
  const parsed = parseLineList(lines);
  const evidence =
    source.data && parsed ? evidenceAt(source.data.sourceCode, parsed) : null;
  const highlight = editable
    ? (evidence ?? []).map((e) => e.line)
    : (item.finalEvidence ?? verdict.evidence).map((e) => e.line);
  const ready =
    final === "pass" ||
    (final === "violation" && evidence !== null && evidence.length > 0);

  const toggleLine = useCallback((line: number) => {
    setLines((old) => {
      const list = parseLineList(old) ?? [];
      return (
        list.includes(line) ? list.filter((l) => l !== line) : [...list, line]
      )
        .sort((a, b) => a - b)
        .join(", ");
    });
  }, []);

  async function save() {
    if (!final || !ready) return;
    setBusy(true);
    try {
      await api.decideReview(item.id, {
        finalVerdict: final,
        evidence: final === "violation" ? (evidence ?? []) : [],
        note: note.trim() === "" ? null : note,
      });
      toast.success("Đã lưu quyết định.");
      onDecided();
    } catch (error) {
      toastProblem(error);
      setBusy(false);
      onStale();
    }
  }

  const tests = source.data?.judgeDetail?.tests;
  const said = VERDICTS[verdict.verdict];
  return (
    <>
      <SplitPane defaultSize="55" minSize="25">
        <div className="flex items-center gap-3 border-b px-4 py-2.5">
          <strong>Bài {shortId(submissionId)}</strong>
          <span className="text-muted">
            {submission.studentName}
            {tests && ` · Accepted · ${tests.length}/${tests.length} test`}
          </span>
          <span className="ml-auto text-xs text-muted">
            J / K để chuyển mục
          </span>
        </div>
        <div className="min-h-0 flex-1">
          {source.data ? (
            <CodeView
              label={`Code của bài ${shortId(submissionId)}`}
              value={source.data.sourceCode}
              highlight={highlight}
              reveal={reveal}
              onLineClick={editable ? toggleLine : undefined}
            />
          ) : (
            <Pending error={source.error} />
          )}
        </div>
      </SplitPane>
      <SplitHandle />
      <SplitPane defaultSize="25" minSize="18" className="overflow-y-auto">
        <div className="space-y-3 p-4">
          <div>
            <div className="text-xs text-muted">
              Ràng buộc {constraint.code}
            </div>
            <strong>
              <ConstraintText text={constraint.text} /> · −
              {constraint.deduction} điểm
            </strong>
          </div>
          <div className="space-y-1 rounded-md bg-panel-hover px-3 py-2">
            <div className="flex items-center gap-2 text-xs">
              {DECIDERS[verdict.decidedBy]}
              <Pill tone={said.tone}>{said.label}</Pill>
            </div>
            {verdict.reasonCode && (
              <div className="font-mono text-xs text-muted">
                {verdict.reasonCode}
              </div>
            )}
            {verdict.evidence.map((e) => (
              <pre
                key={e.line}
                className="overflow-x-auto font-mono text-xs text-muted"
              >
                {e.line} │ {e.text.trim()}
              </pre>
            ))}
          </div>

          {editable ? (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <div className="grid grid-cols-2 gap-2">
                <Button
                  className={cn(
                    "h-9 border border-ok bg-ok/15 font-semibold text-ok enabled:hover:bg-ok/25",
                    final === "pass" && "bg-ok text-bg enabled:hover:bg-ok/85",
                  )}
                  aria-pressed={final === "pass"}
                  onClick={() => setFinal("pass")}
                >
                  Pass
                </Button>
                <Button
                  className={cn(
                    "h-9 border border-bad bg-bad/15 font-semibold text-bad enabled:hover:bg-bad/25",
                    final === "violation" &&
                      "bg-bad text-text enabled:hover:bg-bad/85",
                  )}
                  aria-pressed={final === "violation"}
                  onClick={() => setFinal("violation")}
                >
                  Violation
                </Button>
              </div>
              <Field label="Evidence (số dòng, ví dụ 14, 16-18; hoặc bấm vào số dòng trong code)">
                <Input
                  className="font-mono"
                  value={lines}
                  disabled={final === "pass"}
                  onChange={(event) => setLines(event.target.value)}
                />
              </Field>
              {source.data && evidence === null && (
                <p className="text-xs text-bad">
                  Số dòng không hợp lệ hoặc không có trong code.
                </p>
              )}
              {final === "violation" && evidence?.length === 0 && (
                <p className="text-xs text-bad">
                  Violation cần ít nhất một dòng bằng chứng.
                </p>
              )}
              <Field label="Ghi chú (chỉ TA thấy)">
                <Textarea
                  maxLength={1000}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </Field>
              <Button
                type="submit"
                variant="accent"
                className="h-9 w-full"
                disabled={!ready || busy}
              >
                Lưu quyết định và sang mục kế
              </Button>
            </form>
          ) : (
            <div className="space-y-2">
              {item.finalVerdict ? (
                <>
                  <Pill tone={VERDICTS[item.finalVerdict].tone}>
                    TA quyết: {VERDICTS[item.finalVerdict].label}
                  </Pill>
                  <p className="text-xs text-muted">
                    {item.reviewedBy}
                    {item.reviewedAt && ` · ${shortDate(item.reviewedAt)}`}
                  </p>
                  {item.note && (
                    <p className="break-words whitespace-pre-wrap">
                      {item.note}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-muted">
                  Lab đã công bố, mục này chỉ để xem.
                </p>
              )}
            </div>
          )}
        </div>
      </SplitPane>
    </>
  );
}
