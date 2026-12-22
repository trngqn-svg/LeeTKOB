import type { ReviewQueue } from "../lib/types.ts";
import { Stat } from "./ui/card.tsx";

export function QueueStats({ queue }: { queue: ReviewQueue }) {
  const count = (status: string) =>
    queue.submissions.filter((s) => s.status === status).length;
  const { pendingReviews } = queue.summary;
  const failed = count("failed");
  return (
    <>
      <Stat label="Đang chờ" value={count("queued")} />
      <Stat label="Đang chạy" value={count("running")} />
      <Stat label="Đã chấm" value={count("judged")} className="text-ok" />
      <Stat
        label="Lỗi"
        value={failed}
        className={failed > 0 ? "text-bad" : undefined}
      />
      <Stat
        label="Review còn lại"
        value={pendingReviews}
        className={pendingReviews > 0 ? "text-warn" : undefined}
      />
    </>
  );
}
