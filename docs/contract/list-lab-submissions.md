# Contract — `GET /labs/{labId}/submissions`

Lists the submissions of one lab. A student gets **only their own**; a TA of the class
gets every student's. The list carries no source code: one submission is
[`GET /submissions/{submissionId}`](get-submission.md).

Status: built (task T17 in `docs/TASKS.md`), tested in `tests/contract/list-lab-submissions.test.ts`.

## Who may call it

| Rule           | Value                                                                                                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authenticated  | `Authorization: Bearer <token>`, as in [`auth-login.md`](auth-login.md), section "Using the token". No, unknown or expired token → `unauthenticated` (401).                  |
| Role           | `ta` or `student`. An `admin` → `role-not-allowed` (403).                                                                                                                    |
| Ownership      | The caller must be a member of the lab's class. Anyone else gets `lab-not-found` (404), the **same response** as for a lab that does not exist ([`get-lab.md`](get-lab.md)). |
| What is listed | A student: only the submissions they sent. A TA: every submission of the lab.                                                                                                |

## Request

```
GET /labs/{labId}/submissions
Authorization: Bearer <token>
```

| Part           | Rule                                              |
| -------------- | ------------------------------------------------- |
| `labId` (path) | String. Opaque lab id. Unknown → `lab-not-found`. |

No query parameters and no body. A body, if sent, is ignored.

## Responses

### `200 OK`

```http
HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: private, no-store

{
  "submissions": [
    {
      "id": "sub-91d0e4",
      "studentId": "u-st-1",
      "status": "judged",
      "judgeResult": "accepted",
      "createdAt": "2026-12-15T09:15:00.000Z",
      "finishedAt": "2026-12-15T09:15:03.000Z"
    }
  ]
}
```

| Field                       | Type           | Meaning                                                                                    |
| --------------------------- | -------------- | ------------------------------------------------------------------------------------------ |
| `submissions`               | array          | Newest `createdAt` first. Empty when there is none.                                        |
| `submissions[].id`          | string         | The submission id.                                                                         |
| `submissions[].studentId`   | string         | Who sent it. For a student, always their own id.                                           |
| `submissions[].status`      | string         | `queued`, `running`, `judged` or `failed`, as in [`get-submission.md`](get-submission.md). |
| `submissions[].judgeResult` | string \| null | Set only when `status` is `judged`, as in [`get-submission.md`](get-submission.md).        |
| `submissions[].createdAt`   | string         | ISO 8601 UTC.                                                                              |
| `submissions[].finishedAt`  | string \| null | ISO 8601 UTC, or `null` while it is not `judged` or `failed`.                              |

For a class TA only, each row also includes three numeric fields. Students receive none of them.

- `modelCalls` counts persisted logical calls for this submission, including errors and timeouts. HTTP retries belong to one call.
- `modelCostUsd` sums the stored USD estimates before credits for those calls.
- `cappedChecks` counts checks skipped because the lab reached its cost cap.

All three are zero when there are no matching records. No prompts, request IDs or model replies are returned.

**Never in this answer:** source code, test details, a verdict or a mark. The mark is on
the single submission after Publish ([`get-submission.md`](get-submission.md), member
`published`).

## Errors

Every error is `application/problem+json` (RFC 9457), with `type`, `title`, `status` and
`instance` always present. Every `type` is `https://leetkob.example/problems/<slug>`.

| Slug               | Status | `title`                   | When                                                                   | Extra members                        |
| ------------------ | ------ | ------------------------- | ---------------------------------------------------------------------- | ------------------------------------ |
| `unauthenticated`  | 401    | Authentication required   | No `Authorization: Bearer` header, or the token is unknown or expired. | none                                 |
| `role-not-allowed` | 403    | Your role may not do this | The caller is an admin.                                                | `requiredRole`: `["ta", "student"]`. |
| `lab-not-found`    | 404    | Lab not found             | No such lab, **or** the caller is not a member of its class.           | none                                 |
| `internal`         | 500    | Internal server error     | Unexpected server error. Safe to retry.                                | none                                 |

For `lab-not-found`, `detail` is the same for both causes.

### Order of checks

1. `unauthenticated`
2. `role-not-allowed`
3. `lab-not-found` (existence and membership)
4. `200`

## Not in this contract

Paging and filters. A lab holds at most a few hundred submissions (80 students in the
load test), so the list is not paged.
