# Contract — `POST /submissions/{submissionId}/appeals`

A student appeals **one deduction** of their own submission, after Publish, within 7 days
of Publish, once per deduction (FAQ-13, FAQ-14). A TA of the class then accepts or rejects
it with a reason ([`appeal-decision.md`](appeal-decision.md)).

Status: specified here first. Nothing in this file is implemented yet. The code and the
tests follow in later commits (task T19 in `docs/TASKS.md`).

## The rules, and where they come from

| Rule                                                                                                                        | Source         |
| --------------------------------------------------------------------------------------------------------------------------- | -------------- |
| A student appeals a deduction of **their own** submission, **after** Publish, within **7 days** of Publish.                 | FAQ-13         |
| The appeal must say, in at least one sentence, why the code does not break the constraint.                                  | FAQ-13         |
| Only deductions can be appealed. Test results, and a mark of 0 for a submission that is not Accepted, cannot.               | FAQ-13, FAQ-04 |
| **Each deduction is appealed once.** A rejected appeal cannot be reopened by the student; there is no reopen in the system. | FAQ-14         |

## Who may call it

| Rule          | Value                                                                                                                                                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Authenticated | `Authorization: Bearer <token>`, as in [`auth-login.md`](auth-login.md), section "Using the token". No, unknown or expired token → `unauthenticated` (401).                                                                                            |
| Role          | `student` only. A `ta` or `admin` → `role-not-allowed` (403).                                                                                                                                                                                          |
| Ownership     | The student must have sent the submission. Anyone else, including another student of the same class, gets `submission-not-found` (404), the **same response** as for a submission that does not exist, as in [`get-submission.md`](get-submission.md). |

## Request

```
POST /submissions/{submissionId}/appeals
Authorization: Bearer <token>
Content-Type: application/json
```

| Part                  | Rule                                                                       |
| --------------------- | -------------------------------------------------------------------------- |
| `submissionId` (path) | String. Opaque submission id. Unknown → `submission-not-found`.            |
| `Content-Type`        | `application/json`. A body with any other type → `unsupported-media-type`. |
| Body size             | At most 16 KiB. A larger body → `payload-too-large` (413).                 |

Body:

```json
{
  "constraintCode": "C1",
  "reason": "My code sorts with my own merge function on line 8; line 12 is a comment I left in."
}
```

| Field            | Type   | Rule                                                                                                                                    |
| ---------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `constraintCode` | string | **Required.** The `constraintCode` of one entry of `published.deductions` of the submission ([`get-submission.md`](get-submission.md)). |
| `reason`         | string | **Required.** 1–2000 characters, at least one that is not whitespace (FAQ-13).                                                          |

No other fields are allowed. A body that is missing, not an object, not valid JSON, has
an unknown field or breaks a rule above → `validation-failed` (422). A `constraintCode`
that is not a deduction of this submission (the constraint was not deducted, the code
does not exist, or the submission is not Accepted and has no deductions) is also
`validation-failed`, with the pointer `/constraintCode`.

## Responses

### `201 Created`

```http
HTTP/1.1 201 Created
Content-Type: application/json
Location: /submissions/sub-91d0e4

{
  "id": 7,
  "submissionId": "sub-91d0e4",
  "labId": "lab-7f3c2a",
  "studentId": "u-st-2",
  "constraintCode": "C1",
  "deduction": 3,
  "reason": "My code sorts with my own merge function on line 8; line 12 is a comment I left in.",
  "status": "pending",
  "createdAt": "2026-12-22T08:00:00.000Z",
  "decision": null
}
```

### The appeal object

The same object is returned here, in the TA's list
([`list-lab-appeals.md`](list-lab-appeals.md)), by the decision
([`appeal-decision.md`](appeal-decision.md)) and inside each deduction of
[`get-submission.md`](get-submission.md).

| Field                | Type                                        | Meaning                                                           |
| -------------------- | ------------------------------------------- | ----------------------------------------------------------------- |
| `id`                 | integer                                     | The appeal id, used in `POST /appeals/{appealId}/decision`.       |
| `submissionId`       | string                                      | The appealed submission.                                          |
| `labId`              | string                                      | Its lab.                                                          |
| `studentId`          | string                                      | The student who appealed.                                         |
| `constraintCode`     | string                                      | The appealed deduction.                                           |
| `deduction`          | integer ≥ 0                                 | Points this deduction costs, on the scale of 10 (FAQ-06, FAQ-11). |
| `reason`             | string                                      | The student's reason.                                             |
| `status`             | `"pending"` \| `"accepted"` \| `"rejected"` | `pending` until a TA decides. Final once decided.                 |
| `createdAt`          | string                                      | ISO 8601 UTC.                                                     |
| `decision`           | object \| null                              | `null` while `pending`.                                           |
| `decision.reason`    | string                                      | The TA's reason, shown to the student for both outcomes (FAQ-13). |
| `decision.decidedBy` | string                                      | The TA's user id.                                                 |
| `decision.decidedAt` | string                                      | ISO 8601 UTC.                                                     |

## Errors

Every error is `application/problem+json` (RFC 9457), with `type`, `title`, `status` and
`instance` always present. `title` is fixed per `type`. Every `type` is
`https://leetkob.example/problems/<slug>`. Nothing changes when any of them is answered.

| Slug                     | Status | `title`                             | When                                                                                                                    | Extra members                                  |
| ------------------------ | ------ | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `payload-too-large`      | 413    | Request body is too large           | The body is larger than 16 KiB.                                                                                         | `limitBytes`: 16384.                           |
| `unsupported-media-type` | 415    | Unsupported media type              | A body is sent with a `Content-Type` other than `application/json`.                                                     | none                                           |
| `validation-failed`      | 422    | Request body is invalid             | No body, not valid JSON, breaks the body rules, or `constraintCode` is not a deduction of this submission.              | `errors`: array of `{ "pointer", "message" }`. |
| `unauthenticated`        | 401    | Authentication required             | No `Authorization: Bearer` header, or the token is unknown or expired.                                                  | none                                           |
| `role-not-allowed`       | 403    | Your role may not do this           | The caller is a TA or an admin.                                                                                         | `requiredRole`: `"student"`.                   |
| `submission-not-found`   | 404    | Submission not found                | No such submission, **or** the caller did not send it (step 6 of the walkthrough).                                      | none                                           |
| `lab-not-published`      | 409    | The lab is not published yet        | The submission's lab is not published: there is no deduction to appeal yet (step 2 of the walkthrough, FAQ-08, FAQ-13). | none                                           |
| `appeal-window-closed`   | 409    | The appeal window has closed        | More than 7 days have passed since Publish (FAQ-13).                                                                    | `publishedAt`, `appealDeadline`: ISO 8601.     |
| `appeal-exists`          | 409    | This deduction was already appealed | The student already appealed this deduction, whatever its status (FAQ-14).                                              | `appeal`: the stored appeal object.            |
| `internal`               | 500    | Internal server error               | Unexpected server error. Safe to retry.                                                                                 | none                                           |

For `submission-not-found`, `detail` is the same for every cause, so an appeal on another
student's submission tells nothing about it.

### Order of checks

When several errors apply, the first one in this order wins:

1. `payload-too-large`. The size is checked before the body is read.
2. `unsupported-media-type`, then JSON syntax (`validation-failed`).
3. `unauthenticated`
4. `role-not-allowed`
5. `submission-not-found` (existence and ownership)
6. `lab-not-published`
7. `appeal-window-closed`: refused when the time is at or after `publishedAt` + 7 × 24 hours.
8. `validation-failed` (body rules, then `constraintCode` against the deductions)
9. `appeal-exists`
10. `201`

The check for an existing appeal and the insert run in one transaction, so two requests
cannot both create an appeal for the same deduction.

## What happens when it succeeds

- The appeal is stored as `pending`. The published mark does not change yet.
- It appears in the TA's list ([`list-lab-appeals.md`](list-lab-appeals.md)) and in the
  `appeal` member of the deduction in [`get-submission.md`](get-submission.md).

## Not in this contract

Editing or withdrawing an appeal, appealing a test result or a manual mark (FAQ-13),
reopening a rejected appeal (FAQ-14: the student cannot; a later fix by the TA follows
FAQ-12 and is outside the system), and further review with the lecturer.
