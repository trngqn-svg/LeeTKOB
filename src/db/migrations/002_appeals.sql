-- Migration 002: appeals (T19, docs/contract/create-appeal.md and appeal-decision.md).
-- One appeal per deduction, for ever: the UNIQUE verdict_id (FAQ-14). The lab, the student
-- and the points are read through the verdict, never copied here. A decided appeal always
-- has a reason, an author and a time (FAQ-13).
CREATE TABLE appeals (
  id              INTEGER PRIMARY KEY,
  verdict_id      INTEGER NOT NULL UNIQUE REFERENCES verdicts (id),
  reason          TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at      TEXT NOT NULL,
  decision_reason TEXT,
  decided_by      TEXT REFERENCES users (id),
  decided_at      TEXT,
  CHECK ((status <> 'pending') = (decision_reason IS NOT NULL AND decided_by IS NOT NULL AND decided_at IS NOT NULL))
);
