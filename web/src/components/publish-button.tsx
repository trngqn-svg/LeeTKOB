import { useRef, useState } from "react";
import { toast } from "sonner";
import { shortDate } from "../lib/format.ts";
import { publishBlocker } from "../lib/review.ts";
import { useSession } from "../lib/session.tsx";
import type { LabSummary, ReviewQueue } from "../lib/types.ts";
import { toastProblem } from "./problem.tsx";
import { Button } from "./ui/button.tsx";
import { Dialog, DialogClose, DialogContent } from "./ui/dialog.tsx";
import { Field, Textarea } from "./ui/field.tsx";
import { Pill } from "./ui/pill.tsx";

/** Publish with a confirmation, disabled with the reason while something still blocks it. */
export function PublishButton({
  lab,
  queue,
  onDone,
}: {
  lab: LabSummary;
  queue: ReviewQueue;
  onDone: () => void;
}) {
  const { api } = useSession();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  // One key per action: a retry of the same publish repeats it, another note is a new one.
  const action = useRef<{ note: string; key: string } | null>(null);

  if (queue.labStatus === "published") {
    return (
      <Pill tone="info" className="text-sm">
        Đã công bố {lab.publishedAt && shortDate(lab.publishedAt)}
      </Pill>
    );
  }
  const blocker = publishBlocker(queue, lab.deadline, new Date());

  async function publish() {
    if (action.current?.note !== note) {
      action.current = { note, key: crypto.randomUUID() };
    }
    setBusy(true);
    try {
      const done = await api.publish(lab.id, action.current.key, note);
      toast.success(`Đã công bố điểm của ${done.marksPublished} bài nộp.`);
      setOpen(false);
    } catch (error) {
      toastProblem(error);
    } finally {
      setBusy(false);
      onDone();
    }
  }

  return (
    <div className="text-right">
      <Button
        variant="accent"
        disabled={blocker !== null}
        onClick={() => setOpen(true)}
      >
        Publish
      </Button>
      {blocker && (
        <p className="mt-1 text-xs text-muted">
          {blocker.text} ({blocker.slug})
        </p>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={`Công bố điểm của "${lab.title}"?`}
          description="Sinh viên sẽ thấy điểm và các điểm trừ. Lab không nhận bài nộp nữa và không thể hủy công bố."
        >
          <Field label="Ghi chú cho các TA khác (không bắt buộc)">
            <Textarea
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
          <div className="mt-4 flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="outline">Hủy</Button>
            </DialogClose>
            <Button
              variant="accent"
              disabled={busy}
              onClick={() => void publish()}
            >
              {busy ? "Đang công bố…" : "Xác nhận Publish"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
