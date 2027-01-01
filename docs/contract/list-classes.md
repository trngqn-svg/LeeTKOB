# Contract — `GET /classes`

Lists every class, also one with no members. Who is in each class comes from
[`list-users.md`](list-users.md). A TA or a student reads their own classes with
[`get-my-classes.md`](get-my-classes.md).

Status: specified here first, from [`docs/briefs/admin-accounts.md`](../briefs/admin-accounts.md).
The tests and the code follow in later commits.

## Who may call it

| Rule          | Value                                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authenticated | `Authorization: Bearer <token>`, as in [`auth-login.md`](auth-login.md), section "Using the token". No, unknown or expired token → `unauthenticated` (401). |
| Role          | `admin` only. A `ta` or `student` → `role-not-allowed` (403).                                                                                               |

## Request

```
GET /classes
Authorization: Bearer <token>
```

No query parameters and no body.

## Responses

### `200 OK` — every class

```http
HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: private, no-store

{
  "classes": [
    {
      "id": "class-9b1e",
      "name": "CQ2023/3",
      "createdAt": "2027-01-01T03:00:00.000Z"
    }
  ]
}
```

| Field                 | Type             | Meaning               |
| --------------------- | ---------------- | --------------------- |
| `classes[].id`        | string           | Opaque class id.      |
| `classes[].name`      | string           | The class name.       |
| `classes[].createdAt` | string, ISO 8601 | UTC time of creation. |

Ordered by name.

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

The labs of a class: an admin has no access to labs.
