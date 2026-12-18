# Contract — `GET /classes/{classId}/labs`

Lists the labs of one class, without their statements or tests. The full lab is
[`GET /labs/{labId}`](get-lab.md).

Status: specified here first. Nothing in this file is implemented yet. The code and the
tests follow in later commits (task T17 in `docs/TASKS.md`).

## Who may call it

| Rule          | Value                                                                                                                                                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authenticated | `Authorization: Bearer <token>`, as in [`auth-login.md`](auth-login.md), section "Using the token". No, unknown or expired token → `unauthenticated` (401).                                                                      |
| Role          | `ta` or `student`. An `admin` → `role-not-allowed` (403), as in [`get-lab.md`](get-lab.md).                                                                                                                                      |
| Ownership     | The caller must be a member of the class. Anyone else gets `class-not-found` (404), the **same response** as for a class that does not exist, so a caller cannot learn which class ids exist ([`create-lab.md`](create-lab.md)). |

## Request

```
GET /classes/{classId}/labs
Authorization: Bearer <token>
```

| Part             | Rule                                                  |
| ---------------- | ----------------------------------------------------- |
| `classId` (path) | String. Opaque class id. Unknown → `class-not-found`. |

No query parameters and no body. A body, if sent, is ignored.

## Responses

### `200 OK`

```http
HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: private, no-store

{
  "labs": [
    {
      "id": "lab-7f3c2a",
      "title": "Merge sort",
      "status": "published",
      "deadline": "2026-12-20T17:00:00.000Z",
      "publishedAt": "2026-12-21T09:00:00.000Z",
      "createdAt": "2026-12-14T09:00:00.000Z"
    }
  ]
}
```

| Field                | Type                      | Meaning                                                            |
| -------------------- | ------------------------- | ------------------------------------------------------------------ |
| `labs`               | array                     | Every lab of the class, newest `createdAt` first. Empty when none. |
| `labs[].id`          | string                    | The lab id, used in `GET /labs/{labId}`.                           |
| `labs[].title`       | string                    | The lab's title.                                                   |
| `labs[].status`      | `"open"` \| `"published"` | As in [`get-lab.md`](get-lab.md).                                  |
| `labs[].deadline`    | string \| null            | ISO 8601 UTC, or `null` when the lab has no deadline.              |
| `labs[].publishedAt` | string \| null            | ISO 8601 UTC time of Publish, or `null` before it.                 |
| `labs[].createdAt`   | string                    | ISO 8601 UTC.                                                      |

The answer is the same for a TA and a student.

## Errors

Every error is `application/problem+json` (RFC 9457), with `type`, `title`, `status` and
`instance` always present. Every `type` is `https://leetkob.example/problems/<slug>`.

| Slug               | Status | `title`                   | When                                                                   | Extra members                        |
| ------------------ | ------ | ------------------------- | ---------------------------------------------------------------------- | ------------------------------------ |
| `unauthenticated`  | 401    | Authentication required   | No `Authorization: Bearer` header, or the token is unknown or expired. | none                                 |
| `role-not-allowed` | 403    | Your role may not do this | The caller is an admin.                                                | `requiredRole`: `["ta", "student"]`. |
| `class-not-found`  | 404    | Class not found           | No such class, **or** the caller is not a member of it.                | none                                 |
| `internal`         | 500    | Internal server error     | Unexpected server error. Safe to retry.                                | none                                 |

For `class-not-found`, `detail` is the same for both causes.

### Order of checks

1. `unauthenticated`
2. `role-not-allowed`
3. `class-not-found` (existence and membership)
4. `200`

## Not in this contract

Paging, filters, and a student's mark per lab (read it on each submission,
[`get-submission.md`](get-submission.md), member `published`).
