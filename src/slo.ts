import type { DatabaseSync } from "node:sqlite";

export const deadlineMs = 300_000;
const windowMs = 5 * 60_000;

// A submission enters the denominator when its deadline passes, even when
// every worker is down. UTC ISO timestamps preserve ordering in SQLite.
export function readJudgeWindow(db: DatabaseSync, now: Date) {
  const cutoff = now.getTime() - deadlineMs;
  const rows = db
    .prepare(
      `SELECT created_at, finished_at, status FROM submissions
     WHERE created_at > ? AND created_at <= ?`,
    )
    .iterate(
      new Date(cutoff - windowMs).toISOString(),
      new Date(cutoff).toISOString(),
    );
  let eligible = 0;
  let onTime = 0;
  for (const row of rows) {
    eligible++;
    if (row.status !== "judged" || typeof row.finished_at !== "string")
      continue;
    const elapsed =
      Date.parse(row.finished_at) - Date.parse(String(row.created_at));
    if (elapsed >= 0 && elapsed <= deadlineMs) onTime++;
  }
  return { eligible, onTime };
}
