# Contract — `GET /me`

Reads the account behind the token. The web pages call it after login to know the role
and which pages to show.

Status: specified here first. Nothing in this file is implemented yet. The code and the
tests follow in later commits (task T17 in `docs/TASKS.md`).

## Who may call it

| Rule          | Value                                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authenticated | `Authorization: Bearer <token>`, as in [`auth-login.md`](auth-login.md), section "Using the token". No, unknown or expired token → `unauthenticated` (401). |
| Role          | Any role: `admin`, `ta` or `student`.                                                                                                                       |

## Request

```
GET /me
Authorization: Bearer <token>
```

No query parameters and no body. A body, if sent, is ignored.

## Responses

### `200 OK`

```http
HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: private, no-store

{
  "id": "u-st-1",
  "email": "student1@leetkob.example",
  "displayName": "Student One",
  "role": "student"
}
```

| Field         | Type                               | Meaning                   |
| ------------- | ---------------------------------- | ------------------------- |
| `id`          | string                             | The user's id.            |
| `email`       | string                             | The login email.          |
| `displayName` | string                             | The name shown in the UI. |
| `role`        | `"admin"` \| `"ta"` \| `"student"` | What the account may do.  |

Never in this answer: the password hash, the token or its expiry.

## Errors

Every error is `application/problem+json` (RFC 9457), with `type`, `title`, `status` and
`instance` always present. Every `type` is `https://leetkob.example/problems/<slug>`.

| Slug              | Status | `title`                 | When                                                                   | Extra members |
| ----------------- | ------ | ----------------------- | ---------------------------------------------------------------------- | ------------- |
| `unauthenticated` | 401    | Authentication required | No `Authorization: Bearer` header, or the token is unknown or expired. | none          |
| `internal`        | 500    | Internal server error   | Unexpected server error. Safe to retry.                                | none          |

## Not in this contract

Changing the name, the email or the password, and logging out.
