# Contract — `DELETE /classes/{classId}/members/{userId}`

Takes a TA or a student out of a class. Nothing they did there is deleted. The only TA of a
class cannot be taken out.

Status: built, from [`docs/briefs/admin-accounts.md`](../briefs/admin-accounts.md), tested in
`tests/contract/admin-accounts.test.ts`.

## Who may call it

| Rule          | Value                                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authenticated | `Authorization: Bearer <token>`, as in [`auth-login.md`](auth-login.md), section "Using the token". No, unknown or expired token → `unauthenticated` (401). |
| Role          | `admin` only. A `ta` or `student` → `role-not-allowed` (403).                                                                                               |

## Request

```
DELETE /classes/{classId}/members/{userId}
Authorization: Bearer <token>
```

| Path parameter | Rule                                                                                         |
| -------------- | -------------------------------------------------------------------------------------------- |
| `classId`      | String. Opaque class id. Unknown → `class-not-found`.                                        |
| `userId`       | String. Opaque account id. Unknown → `user-not-found`. An admin → `admin-account-protected`. |

No query parameters and no body.

## Responses

### `200 OK` — the account is not in the class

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

The answer is the account with its classes after the change.

Never in this answer: a password or its hash.

## Errors

Every error is `application/problem+json` (RFC 9457), with `type`, `title`, `status` and
`instance` always present. Every `type` is `https://leetkob.example/problems/<slug>`.

| Slug                      | Status | `title`                               | When                                                                   | Extra members              |
| ------------------------- | ------ | ------------------------------------- | ---------------------------------------------------------------------- | -------------------------- |
| `unauthenticated`         | 401    | Authentication required               | No `Authorization: Bearer` header, or the token is unknown or expired. | none                       |
| `role-not-allowed`        | 403    | Your role may not do this             | The caller is a TA or a student.                                       | `requiredRole`: `"admin"`. |
| `class-not-found`         | 404    | Class not found                       | No class has this id.                                                  | none                       |
| `user-not-found`          | 404    | User not found                        | No account has this id.                                                | none                       |
| `admin-account-protected` | 409    | Admin accounts cannot be changed here | The account in the path is an admin.                                   | none                       |
| `last-ta`                 | 409    | A class needs at least one TA         | The account is the only TA of the class.                               | none                       |
| `internal`                | 500    | Internal server error                 | Unexpected server error. Read the list again before retrying.          | none                       |

### Order of checks

When several errors apply, the first one in this order wins:

1. `unauthenticated`
2. `role-not-allowed`
3. `class-not-found`
4. `user-not-found`
5. `admin-account-protected`
6. `last-ta`
7. `200`

## What happens when it succeeds

- From the next request a TA gets the answers of a TA of another class, and a student no
  longer sees the labs of the class or can submit to them.
- Labs, submissions, verdicts, marks and appeals stay, and a student still reads their own
  submissions by id ([`get-submission.md`](get-submission.md)). Putting the account back
  restores the access.
- Repeating the call, or removing an account that is not in the class, gives the same answer.
- A TA can leave when the class keeps another one. To replace the only TA, add the new one
  first.

## Not in this contract

Deleting the account or its work.
