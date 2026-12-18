# Contract — `GET /labs/{labId}/appeals`

Lists the appeals of one lab for its TAs, so they can decide the pending ones
([`appeal-decision.md`](appeal-decision.md)). A student reads their own appeals on each
submission ([`get-submission.md`](get-submission.md), `published.deductions[].appeal`).

Status: specified here first. Nothing in this file is implemented yet. The code and the
tests follow in later commits (task T19 in `docs/TASKS.md`).

## Who may call it

| Rule          | Value                                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authenticated | `Authorization: Bearer <token>`, as in [`auth-login.md`](auth-login.md), section "Using the token". No, unknown or expired token → `unauthenticated` (401). |
| Role          | `ta` only. A `student` or `admin` → `role-not-allowed` (403).                                                                                               |
| Ownership     | The TA must be assigned to the lab's class. A TA of another class gets `lab-not-found` (404), the **same response** as for a lab that does not exist.       |

## Request

```
GET /labs/{labId}/appeals
GET /labs/{labId}/appeals?status=pending
Authorization: Bearer <token>
```

| Part             | Rule                                                                                                                        |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `labId` (path)   | String. Opaque lab id. Unknown → `lab-not-found`.                                                                           |
| `status` (query) | Optional: `pending`, `accepted` or `rejected`. Without it, every appeal. Any other value, or given twice → `invalid-query`. |

No other query parameter is allowed: one → `invalid-query`. No body.

## Responses

### `200 OK`

```http
HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: private, no-store

{
  "appeals": [
    {
      "id": 7,
      "submissionId": "sub-91d0e4",
      "labId": "lab-7f3c2a",
      "studentId": "u-st-2",
      "constraintCode": "C1",
      "deduction": 3,
      "reason": "My code sorts with my own merge function on line 8; line 12 is a comment I left in.",
      "status": "pending",
      "createdAt": "2026-12-22T08:00:00.000Z",
      "decision": null,
      "evidence": [{ "line": 12, "text": "std::sort(a, a + n);" }]
    }
  ],
  "pendingCount": 1
}
```

| Field                | Type                      | Meaning                                                                                                           |
| -------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `appeals`            | array                     | The appeal objects of [`create-appeal.md`](create-appeal.md), oldest `createdAt` first. Empty when none match.    |
| `appeals[].evidence` | array of `{ line, text }` | The evidence lines of the deduction, as the TA decided them in the review queue. The source is on the submission. |
| `pendingCount`       | integer ≥ 0               | Appeals of the lab still `pending`, whatever the `status` filter.                                                 |

## Errors

Every error is `application/problem+json` (RFC 9457), with `type`, `title`, `status` and
`instance` always present. Every `type` is `https://leetkob.example/problems/<slug>`.

| Slug               | Status | `title`                    | When                                                                        | Extra members           |
| ------------------ | ------ | -------------------------- | --------------------------------------------------------------------------- | ----------------------- |
| `invalid-query`    | 400    | Query parameter is invalid | `status` has another value or is given twice, or another parameter is sent. | none                    |
| `unauthenticated`  | 401    | Authentication required    | No `Authorization: Bearer` header, or the token is unknown or expired.      | none                    |
| `role-not-allowed` | 403    | Your role may not do this  | The caller is a student or an admin.                                        | `requiredRole`: `"ta"`. |
| `lab-not-found`    | 404    | Lab not found              | No such lab, **or** the TA is not assigned to its class.                    | none                    |
| `internal`         | 500    | Internal server error      | Unexpected server error. Safe to retry.                                     | none                    |

### Order of checks

1. `unauthenticated`
2. `role-not-allowed`
3. `lab-not-found` (existence and membership)
4. `invalid-query`
5. `200`

## Not in this contract

Paging, and appeals across several labs.
