# Contract — `GET /users`

Lists every account with its classes, for the admin page.

Status: specified here first, from [`docs/briefs/admin-accounts.md`](../briefs/admin-accounts.md).
The tests and the code follow in later commits.

## Who may call it

| Rule          | Value                                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authenticated | `Authorization: Bearer <token>`, as in [`auth-login.md`](auth-login.md), section "Using the token". No, unknown or expired token → `unauthenticated` (401). |
| Role          | `admin` only. A `ta` or `student` → `role-not-allowed` (403).                                                                                               |

## Request

```
GET /users
Authorization: Bearer <token>
```

No query parameters and no body.

## Responses

### `200 OK` — every account

```http
HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: private, no-store

{
  "users": [
    {
      "id": "u-3f0c",
      "email": "an.nguyen@leetkob.example",
      "displayName": "An Nguyen",
      "role": "student",
      "createdAt": "2027-01-01T03:00:00.000Z",
      "classes": [
        {
          "id": "class-a",
          "name": "Class A"
        }
      ]
    }
  ]
}
```

| Field                 | Type                               | Meaning                                                     |
| --------------------- | ---------------------------------- | ----------------------------------------------------------- |
| `users[].id`          | string                             | Opaque account id.                                          |
| `users[].email`       | string                             | The login email.                                            |
| `users[].displayName` | string                             | The name shown in the pages.                                |
| `users[].role`        | `"admin"` \| `"ta"` \| `"student"` | What the account may do.                                    |
| `users[].createdAt`   | string, ISO 8601                   | UTC time of creation.                                       |
| `users[].classes`     | array of `{ id, name }`            | The classes the account is in, by name. Empty for an admin. |

Ordered by email, ignoring letter case. The list is not paged: a course has some hundreds of
accounts.

Never in this answer: a password or its hash.

## Errors

Every error is `application/problem+json` (RFC 9457), with `type`, `title`, `status` and
`instance` always present. Every `type` is `https://leetkob.example/problems/<slug>`.

| Slug               | Status | `title`                   | When                                                                   | Extra members              |
| ------------------ | ------ | ------------------------- | ---------------------------------------------------------------------- | -------------------------- |
| `unauthenticated`  | 401    | Authentication required   | No `Authorization: Bearer` header, or the token is unknown or expired. | none                       |
| `role-not-allowed` | 403    | Your role may not do this | The caller is a TA or a student.                                       | `requiredRole`: `"admin"`. |
| `internal`         | 500    | Internal server error     | Unexpected server error. Read the list again before retrying.          | none                       |

### Order of checks

When several errors apply, the first one in this order wins:

1. `unauthenticated`
2. `role-not-allowed`
3. `200`

## Not in this contract

Paging, searching on the server, and the last time someone signed in.
