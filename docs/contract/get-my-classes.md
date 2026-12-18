# Contract — `GET /me/classes`

Lists the classes the caller belongs to. A TA and a student start from here to reach the
labs of their class ([`list-class-labs.md`](list-class-labs.md)).

Status: specified here first. Nothing in this file is implemented yet. The code and the
tests follow in later commits (task T17 in `docs/TASKS.md`).

## Who may call it

| Rule          | Value                                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authenticated | `Authorization: Bearer <token>`, as in [`auth-login.md`](auth-login.md), section "Using the token". No, unknown or expired token → `unauthenticated` (401). |
| Role          | Any role. An admin belongs to no class, so an admin gets an empty list.                                                                                     |

## Request

```
GET /me/classes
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
  "classes": [
    { "id": "class-a", "name": "CS101 - Group A" }
  ]
}
```

| Field            | Type   | Meaning                                                                             |
| ---------------- | ------ | ----------------------------------------------------------------------------------- |
| `classes`        | array  | Every class the caller is a member of, ordered by `name`. Empty when there is none. |
| `classes[].id`   | string | The class id, used in `GET /classes/{classId}/labs`.                                |
| `classes[].name` | string | The class name.                                                                     |

Never in this answer: the other members of a class.

## Errors

Every error is `application/problem+json` (RFC 9457), with `type`, `title`, `status` and
`instance` always present. Every `type` is `https://leetkob.example/problems/<slug>`.

| Slug              | Status | `title`                 | When                                                                   | Extra members |
| ----------------- | ------ | ----------------------- | ---------------------------------------------------------------------- | ------------- |
| `unauthenticated` | 401    | Authentication required | No `Authorization: Bearer` header, or the token is unknown or expired. | none          |
| `internal`        | 500    | Internal server error   | Unexpected server error. Safe to retry.                                | none          |

## Not in this contract

Creating classes, adding members, and paging. A user belongs to a few classes, so the
list is not paged.
