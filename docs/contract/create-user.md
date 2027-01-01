# Contract — `POST /users`

Creates a TA or a student account. The person signs in with the email and the password the
admin chose, through [`auth-login.md`](auth-login.md).

Status: specified here first, from [`docs/briefs/admin-accounts.md`](../briefs/admin-accounts.md).
The tests and the code follow in later commits.

## Who may call it

| Rule          | Value                                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authenticated | `Authorization: Bearer <token>`, as in [`auth-login.md`](auth-login.md), section "Using the token". No, unknown or expired token → `unauthenticated` (401). |
| Role          | `admin` only. A `ta` or `student` → `role-not-allowed` (403).                                                                                               |

## Request

```
POST /users
Authorization: Bearer <token>
Content-Type: application/json
```

Body:

```json
{
  "email": "an.nguyen@leetkob.example",
  "displayName": "An Nguyen",
  "role": "student",
  "password": "<8 to 128 characters>"
}
```

| Field         | Type   | Rule                                                                                                                             |
| ------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `email`       | string | **Required.** 3–254 characters after trimming, no space inside, and text on both sides of one `@`. Unique, ignoring letter case. |
| `displayName` | string | **Required.** 1–100 characters after trimming.                                                                                   |
| `role`        | string | **Required.** `"ta"` or `"student"`. `"admin"` is refused: an admin account comes only from the seed command on the server.      |
| `password`    | string | **Required.** 8–128 characters, taken as sent (not trimmed). Login accepts up to 128.                                            |

No other fields are allowed. A body that is missing, not an object, not valid JSON, has an
unknown field, or breaks a rule above → `validation-failed` (422), with every error at once.

## Responses

### `201 Created` — the account was created

```http
HTTP/1.1 201 Created
Content-Type: application/json
Cache-Control: private, no-store
Location: /users/u-3f0c

{
  "id": "u-3f0c",
  "email": "an.nguyen@leetkob.example",
  "displayName": "An Nguyen",
  "role": "student",
  "createdAt": "2027-01-01T03:00:00.000Z",
  "classes": []
}
```

| Field         | Type                               | Meaning                                                     |
| ------------- | ---------------------------------- | ----------------------------------------------------------- |
| `id`          | string                             | Opaque account id.                                          |
| `email`       | string                             | The login email.                                            |
| `displayName` | string                             | The name shown in the pages.                                |
| `role`        | `"admin"` \| `"ta"` \| `"student"` | What the account may do.                                    |
| `createdAt`   | string, ISO 8601                   | UTC time of creation.                                       |
| `classes`     | array of `{ id, name }`            | The classes the account is in, by name. Empty for an admin. |

Never in this answer: a password or its hash.

## Errors

Every error is `application/problem+json` (RFC 9457), with `type`, `title`, `status` and
`instance` always present. Every `type` is `https://leetkob.example/problems/<slug>`.

| Slug                     | Status | `title`                           | When                                                                     | Extra members                                                                  |
| ------------------------ | ------ | --------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `unsupported-media-type` | 415    | Unsupported media type            | A body is sent with a `Content-Type` other than `application/json`.      | none                                                                           |
| `unauthenticated`        | 401    | Authentication required           | No `Authorization: Bearer` header, or the token is unknown or expired.   | none                                                                           |
| `role-not-allowed`       | 403    | Your role may not do this         | The caller is a TA or a student.                                         | `requiredRole`: `"admin"`.                                                     |
| `validation-failed`      | 422    | Request body is invalid           | No body, a body that is not valid JSON, or one that breaks a rule above. | `errors`: array of `{ "pointer": "/field", "message": "..." }` (JSON Pointer). |
| `email-taken`            | 409    | This email already has an account | An account already has this email, in any letter case.                   | none                                                                           |
| `internal`               | 500    | Internal server error             | Unexpected server error. Read the list again before retrying.            | none                                                                           |

### Order of checks

When several errors apply, the first one in this order wins:

1. `unsupported-media-type`, then JSON syntax (`validation-failed`). The body is parsed before authentication.
2. `unauthenticated`
3. `role-not-allowed`
4. `validation-failed`
5. `email-taken`
6. `201`

## What happens when it succeeds

- Only the scrypt hash of the password is stored.
- The account is in no class yet: [`add-class-member.md`](add-class-member.md) puts it in one.
- Sending the same body twice answers `email-taken` the second time, so a retry creates nothing.

## Not in this contract

Creating an admin, inviting by email, importing a list, and changing or deleting an account.
