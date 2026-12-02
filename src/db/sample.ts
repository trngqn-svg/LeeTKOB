// The TA's sample of the passes (brief section 3, PA#4 rubric criterion 4): ceil(10%) of
// the pass verdicts of a lab, drawn at random by the server, not the first ones.
import type { DatabaseSync } from "node:sqlite";

/** A small seeded generator in [0, 1), so a test can name the exact sample. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Tops the lab's sample up to ceil(10%) of its pass verdicts, once judging is over: the
 * deadline has passed (or there is none), no submission is queued or running, and the
 * lab is not published. Picks among the passes without a review item, uniformly at
 * random. Calling it again adds nothing unless new passes arrived. Returns how many
 * items it added.
 */
export function drawPassSample(
  db: DatabaseSync,
  labId: string,
  at: Date,
  random: () => number,
): number {
  db.exec("BEGIN IMMEDIATE");
  try {
    const lab = db
      .prepare("SELECT deadline, status FROM labs WHERE id = ?")
      .get(labId) as { deadline: string | null; status: string } | undefined;
    const unjudged = (
      db
        .prepare(
          "SELECT COUNT(*) AS n FROM submissions WHERE lab_id = ? AND status IN ('queued', 'running')",
        )
        .get(labId) as { n: number }
    ).n;
    if (
      !lab ||
      lab.status === "published" ||
      (lab.deadline !== null &&
        new Date(lab.deadline).getTime() >= at.getTime()) ||
      unjudged > 0
    ) {
      db.exec("COMMIT");
      return 0;
    }

    const passes = db
      .prepare(
        `SELECT v.id, r.id AS item_id, r.reason FROM verdicts v
             JOIN submissions s ON s.id = v.submission_id
             LEFT JOIN review_items r ON r.verdict_id = v.id
            WHERE s.lab_id = ? AND v.verdict = 'pass'
            ORDER BY v.id`,
      )
      .all(labId) as {
      id: number;
      item_id: number | null;
      reason: string | null;
    }[];
    const sampled = passes.filter((p) => p.reason === "sample").length;
    const want = Math.ceil(passes.length / 10) - sampled;
    const free = passes.filter((p) => p.item_id === null).map((p) => p.id);
    // Partial Fisher-Yates: the first `take` slots end up a uniform random choice.
    const take = Math.min(Math.max(want, 0), free.length);
    for (let i = 0; i < take; i++) {
      const j = i + Math.floor(random() * (free.length - i));
      [free[i], free[j]] = [free[j]!, free[i]!];
    }
    const insert = db.prepare(
      "INSERT INTO review_items (verdict_id, lab_id, reason) VALUES (?, ?, 'sample')",
    );
    for (const id of free.slice(0, take)) insert.run(id, labId);
    db.exec("COMMIT");
    return take;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
