# Contract — `POST /appeals/{appealId}/decision`

A TA accepts or rejects one pending appeal, **always with a reason** (FAQ-13). An accepted
appeal removes the deduction and changes the published mark; a rejected one leaves the
mark and shows the reason to the student. An appeal is decided once and is never
reopened (FAQ-14).

Status: specified here first. Nothing in this file is implemented yet. The code and the
tests follow in later commits (task T19 in `docs/TASKS.md`).

## Who may call it

| Rule          | Value                                                                                                                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authenticated | `Authorization: Bearer <token>`, as in [`auth-login.md`](auth-login.md), section "Using the token". No, unknown or expired token → `unauthenticated` (401).                                                |
| Role          | `ta` only. A `student` or `admin` → `role-not-allowed` (403).                                                                                                                                              |
| Ownership     | The TA must be assigned to the class of the appeal's lab. A TA of another class gets `appeal-not-found` (404), the **same response** as for an appeal that does not exist. Any TA of the class may decide. |

## Request

```
POST /appeals/{appealId}/decision
Authorization: Bearer <token>
Content-Type: application/json
```

| Part              | Rule                                                                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| `appealId` (path) | A positive integer, the `id` of the appeal object. Unknown, or not a positive integer → `appeal-not-found`. |
| `Content-Type`    | `application/json`. A body with any other type → `unsupported-media-type`.                                  |
| Body size         | At most 16 KiB. A larger body → `payload-too-large` (413).                                                  |

Body:

```json
{
  "decision": "rejected",
  "reason": "Line 12 is code, not a comment: it calls std::sort on the whole array."
}
```

| Field      | Type                         | Rule                                                                                                                   |
| ---------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `decision` | `"accepted"` \| `"rejected"` | **Required.**                                                                                                          |
| `reason`   | string                       | **Required for both decisions** (FAQ-13). 1–1000 characters, at least one that is not whitespace. The student sees it. |

No other fields are allowed. A body that is missing, not an object, not valid JSON, has
an unknown field or breaks a rule above → `validation-failed` (422).

## Responses

### `200 OK`

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "appeal": {
    "id": 7,
    "submissionId": "sub-91d0e4",
    "labId": "lab-7f3c2a",
    "studentId": "u-st-2",
    "constraintCode": "C1",
    "deduction": 3,
    "reason": "My code sorts with my own merge function on line 8; line 12 is a comment I left in.",
    "status": "rejected",
    "createdAt": "2026-12-22T08:00:00.000Z",
    "decision": {
      "reason": "Line 12 is code, not a comment: it calls std::sort on the whole array.",
      "decidedBy": "u-ta-1",
      "decidedAt": "2026-12-22T10:30:00.000Z"
    }
  },
  "mark": 7
}
```

| Field    | Type            | Meaning                                                                                                               |
| -------- | --------------- | --------------------------------------------------------------------------------------------------------------------- |
| `appeal` | object          | The appeal object of [`create-appeal.md`](create-appeal.md), now decided.                                             |
| `mark`   | number, 0 to 10 | The submission's published mark after this decision, as `published.mark` in [`get-submission.md`](get-submission.md). |

### Deciding again

An appeal is decided **once**, and never reopened (FAQ-14).

- The same decision again (the same `decision` and the same `reason`), for example a
  retried request: `200` with the stored appeal. Nothing changes.
- A different decision → `appeal-already-decided` (409). Nothing changes.

If two TAs decide the same appeal at the same moment, one decision is stored. The other
TA gets `200` if the two are the same, otherwise `appeal-already-decided`.

## Errors

Every error is `application/problem+json` (RFC 9457), with `type`, `title`, `status` and
`instance` always present. `title` is fixed per `type`. Every `type` is
`https://leetkob.example/problems/<slug>`. Nothing changes when any of them is answered.

| Slug                     | Status | `title`                       | When                                                                   | Extra members                                  |
| ------------------------ | ------ | ----------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------- |
| `payload-too-large`      | 413    | Request body is too large     | The body is larger than 16 KiB.                                        | `limitBytes`: 16384.                           |
| `unsupported-media-type` | 415    | Unsupported media type        | A body is sent with a `Content-Type` other than `application/json`.    | none                                           |
| `validation-failed`      | 422    | Request body is invalid       | No body, not valid JSON, or the body breaks the rules above.           | `errors`: array of `{ "pointer", "message" }`. |
| `unauthenticated`        | 401    | Authentication required       | No `Authorization: Bearer` header, or the token is unknown or expired. | none                                           |
| `role-not-allowed`       | 403    | Your role may not do this     | The caller is a student or an admin.                                   | `requiredRole`: `"ta"`.                        |
| `appeal-not-found`       | 404    | Appeal not found              | No such appeal, **or** the TA is not assigned to the class of its lab. | none                                           |
| `appeal-already-decided` | 409    | The appeal is already decided | The appeal is decided, with a different decision or reason (FAQ-14).   | `appeal`: the stored appeal object.            |
| `internal`               | 500    | Internal server error         | Unexpected server error. Safe to retry with the same body.             | none                                           |

For `appeal-not-found`, `detail` is the same for both causes.

There is no time limit on the TA's decision: the 7 days of FAQ-13 limit when a student
may appeal, not when the TA answers.

### Order of checks

1. `payload-too-large`
2. `unsupported-media-type`, then JSON syntax (`validation-failed`)
3. `unauthenticated`
4. `role-not-allowed`
5. `appeal-not-found` (existence and membership)
6. `validation-failed` (body rules)
7. The appeal is already decided: `200` with the stored appeal if the decision is the same, otherwise `appeal-already-decided`
8. `200`

The check of the appeal's state and the decision run in one transaction.

## What happens when it succeeds

- The appeal keeps who decided, when and why (`decision`).
- `accepted`: the deduction no longer counts. The submission's `published.mark` goes up by
  the deduction, never above 10 (FAQ-11). The review item and the pipeline's verdict stay
  as they were, so the history is kept.
- `rejected`: the mark does not change. The student sees the reason on the submission.

## Not in this contract

Reopening a decided appeal (FAQ-14 says a student cannot; a TA who finds a mistake later
corrects the mark outside this endpoint, FAQ-12), and deciding several appeals in one call.
