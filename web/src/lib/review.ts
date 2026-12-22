import type {
  Constraint,
  QueueSubmission,
  ReviewItem,
  ReviewQueue,
  Verdict,
} from "./types.ts";

export interface QueueEntry {
  item: ReviewItem;
  verdict: Verdict;
  submission: QueueSubmission;
  constraint: Omit<Constraint, "bannedNames">;
}

/** Every verdict that has a review item, oldest submission first, as the server orders them. */
export function queueEntries(queue: ReviewQueue): QueueEntry[] {
  const byCode = new Map(queue.constraints.map((c) => [c.code, c]));
  return queue.submissions.flatMap((submission) =>
    submission.verdicts.flatMap((verdict) => {
      const constraint = byCode.get(verdict.constraintCode);
      return verdict.reviewItem && constraint
        ? [{ item: verdict.reviewItem, verdict, submission, constraint }]
        : [];
    }),
  );
}

/** The next pending item after `itemId`, wrapping around; null when none is left. */
export function nextPending(
  entries: QueueEntry[],
  itemId: number,
): number | null {
  const at = entries.findIndex((entry) => entry.item.id === itemId);
  const after = [
    ...entries.slice(at + 1),
    ...entries.slice(0, Math.max(at, 0)),
  ];
  return (
    after.find((entry) => entry.item.status === "pending")?.item.id ?? null
  );
}

/**
 * Why Publish would be refused now, with the contract's error name, or null. The server
 * checks again (docs/contract/publish-lab.md); this only explains the disabled button.
 */
export function publishBlocker(
  queue: ReviewQueue,
  deadline: string | null,
  now: Date,
): { slug: string; text: string } | null {
  if (queue.labStatus === "published") return null;
  if (deadline !== null && new Date(deadline) > now) {
    return { slug: "deadline-not-passed", text: "Chưa hết hạn nộp" };
  }
  const { pendingReviews, unjudgedSubmissions, failedSubmissions } =
    queue.summary;
  const parts = [
    pendingReviews > 0 && `${pendingReviews} mục review chưa quyết`,
    unjudgedSubmissions > 0 && `${unjudgedSubmissions} bài đang chấm`,
    failedSubmissions > 0 && `${failedSubmissions} bài chấm lỗi`,
  ].filter((part) => part !== false);
  return parts.length === 0
    ? null
    : { slug: "reviews-pending", text: `Còn ${parts.join(", ")}` };
}
