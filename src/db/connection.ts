import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

/** Where the database lives when DB_PATH is not set: a git-ignored folder. */
export const DEFAULT_DB_PATH = "data/leetkob.db";

/**
 * Opens (and creates if needed) the SQLite file, then runs the three pragmas every
 * connection needs (docs/ARCHITECTURE.md, section 3). ":memory:" gives a private
 * in-memory database, which the tests use.
 */
export function openDatabase(path: string): DatabaseSync {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  try {
    // Waiting inside a journal-mode upgrade can hold a read lock that blocks
    // the current writer's COMMIT. Let SQLite unwind before waiting instead.
    const deadline = performance.now() + 5000;
    const pause = new Int32Array(new SharedArrayBuffer(4));
    db.exec("PRAGMA foreign_keys = ON");
    for (;;) {
      try {
        db.exec("PRAGMA journal_mode = WAL");
        break;
      } catch (error) {
        const remaining = deadline - performance.now();
        if ((error as { errcode?: number }).errcode !== 5 || remaining <= 0)
          throw error;
        Atomics.wait(pause, 0, 0, Math.min(25, remaining));
      }
    }
    db.exec("PRAGMA busy_timeout = 5000");
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
