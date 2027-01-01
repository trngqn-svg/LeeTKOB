# Contract — `PUT /users/{userId}/password`

Sets a new password for a TA or a student who lost theirs, or whose first one was mistyped.

Status: specified here first, from [`docs/briefs/admin-accounts.md`](../briefs/admin-accounts.md).
The tests and the code follow in later commits.

## Who may call it

| Rule          | Value                                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authenticated | `Authorization: Bearer <token>`, as in [`auth-login.md`](auth-login.md), section "Using the token". No, unknown or expired token → `unauthenticated` (401). |
| Role          | `admin` only. A `ta` or `student` → `role-not-allowed` (403).                                                                                               |

## Request

```
PUT /users/{userId}/password
Authorization: Bearer <token>
Content-Type: application/json
```

| Path parameter | Rule                                                                                         |
| -------------- | -------------------------------------------------------------------------------------------- |
| `userId`       | String. Opaque account id. Unknown → `user-not-found`. An admin → `admin-account-protected`. |

Body:

```json
{
  "password": "<8 to 128 characters>"
}
```

| Field      | Type   | Rule                                                                                  |
| ---------- | ------ | ------------------------------------------------------------------------------------- |
| `password` | string | **Required.** 8–128 characters, taken as sent (not trimmed). Login accepts up to 128. |

No other fields are allowed. A body that is missing, not an object, not valid JSON, has an
unknown field, or breaks a rule above → `validation-failed` (422), with every error at once.

## Responses

### `200 OK` — the password is changed

```http
HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: private, no-store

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

| Slug                      | Status | `title`                               | When                                                                     | Extra members                                                                  |
| ------------------------- | ------ | ------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `unsupported-media-type`  | 415    | Unsupported media type                | A body is sent with a `Content-Type` other than `application/json`.      | none                                                                           |
| `unauthenticated`         | 401    | Authentication required               | No `Authorization: Bearer` header, or the token is unknown or expired.   | none                                                                           |
| `role-not-allowed`        | 403    | Your role may not do this             | The caller is a TA or a student.                                         | `requiredRole`: `"admin"`.                                                     |
| `user-not-found`          | 404    | User not found                        | No account has this id.                                                  | none                                                                           |
| `validation-failed`       | 422    | Request body is invalid               | No body, a body that is not valid JSON, or one that breaks a rule above. | `errors`: array of `{ "pointer": "/field", "message": "..." }` (JSON Pointer). |
| `admin-account-protected` | 409    | Admin accounts cannot be changed here | The account in the path is an admin.                                     | none                                                                           |
| `internal`                | 500    | Internal server error                 | Unexpected server error. Read the list again before retrying.            | none                                                                           |

### Order of checks

When several errors apply, the first one in this order wins:

1. `unsupported-media-type`, then JSON syntax (`validation-failed`). The body is parsed before authentication.
2. `unauthenticated`
3. `role-not-allowed`
4. `user-not-found`
5. `validation-failed`
6. `admin-account-protected`
7. `200`

## What happens when it succeeds

- The old password stops working, and every session of the account ends: its tokens answer
  `unauthenticated` from then on. Both happen in one transaction.
- Running the seed command again sets a seeded account back to `SEED_PASSWORD`.

## Not in this contract

Changing an admin's password, and a user changing their own.
