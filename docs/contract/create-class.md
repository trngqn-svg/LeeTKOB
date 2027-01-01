# Contract — `POST /classes`

Creates a class together with its first TA. A class always has at least one TA, so that
someone can review its submissions and publish its marks.

Status: built, from [`docs/briefs/admin-accounts.md`](../briefs/admin-accounts.md), tested in
`tests/contract/admin-accounts.test.ts`.

## Who may call it

| Rule          | Value                                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authenticated | `Authorization: Bearer <token>`, as in [`auth-login.md`](auth-login.md), section "Using the token". No, unknown or expired token → `unauthenticated` (401). |
| Role          | `admin` only. A `ta` or `student` → `role-not-allowed` (403).                                                                                               |

## Request

```
POST /classes
Authorization: Bearer <token>
Content-Type: application/json
```

Body:

```json
{
  "name": "CQ2023/3",
  "taId": "u-7c21"
}
```

| Field  | Type   | Rule                                                                                         |
| ------ | ------ | -------------------------------------------------------------------------------------------- |
| `name` | string | **Required.** 1–100 characters after trimming. Unique, letter case as written.               |
| `taId` | string | **Required.** The id of a TA account. An unknown id, a student or an admin breaks this rule. |

No other fields are allowed. A body that is missing, not an object, not valid JSON, has an
unknown field, or breaks a rule above → `validation-failed` (422), with every error at once.

## Responses

### `201 Created` — the class was created

```http
HTTP/1.1 201 Created
Content-Type: application/json
Cache-Control: private, no-store
Location: /classes/class-9b1e

{
  "id": "class-9b1e",
  "name": "CQ2023/3",
  "createdAt": "2027-01-01T03:00:00.000Z"
}
```

| Field       | Type             | Meaning               |
| ----------- | ---------------- | --------------------- |
| `id`        | string           | Opaque class id.      |
| `name`      | string           | The class name.       |
| `createdAt` | string, ISO 8601 | UTC time of creation. |

## Errors

Every error is `application/problem+json` (RFC 9457), with `type`, `title`, `status` and
`instance` always present. Every `type` is `https://leetkob.example/problems/<slug>`.

| Slug                     | Status | `title`                               | When                                                                     | Extra members                                                                  |
| ------------------------ | ------ | ------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `unsupported-media-type` | 415    | Unsupported media type                | A body is sent with a `Content-Type` other than `application/json`.      | none                                                                           |
| `unauthenticated`        | 401    | Authentication required               | No `Authorization: Bearer` header, or the token is unknown or expired.   | none                                                                           |
| `role-not-allowed`       | 403    | Your role may not do this             | The caller is a TA or a student.                                         | `requiredRole`: `"admin"`.                                                     |
| `validation-failed`      | 422    | Request body is invalid               | No body, a body that is not valid JSON, or one that breaks a rule above. | `errors`: array of `{ "pointer": "/field", "message": "..." }` (JSON Pointer). |
| `class-name-taken`       | 409    | A class with this name already exists | A class already has exactly this name.                                   | none                                                                           |
| `internal`               | 500    | Internal server error                 | Unexpected server error. Read the list again before retrying.            | none                                                                           |

### Order of checks

When several errors apply, the first one in this order wins:

1. `unsupported-media-type`, then JSON syntax (`validation-failed`). The body is parsed before authentication.
2. `unauthenticated`
3. `role-not-allowed`
4. `validation-failed`
5. `class-name-taken`
6. `201`

## What happens when it succeeds

- The class and the membership of its TA are stored in one transaction. The TA can create
  labs in it at once. [`add-class-member.md`](add-class-member.md) adds the others.
- Sending the same body twice answers `class-name-taken` the second time.

## Not in this contract

Renaming or deleting a class.
