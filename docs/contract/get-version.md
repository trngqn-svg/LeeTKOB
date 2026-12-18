# Contract — `GET /version`

Says which build is running: the git commit the image was built from. The marker checks
that it matches the tag `pa5` (task H2 in `docs/TASKS.md`), and `PA5.md` uses it to show a
deploy or a rollback took effect.

Status: specified here first. The code and its test follow (task T20 in `docs/TASKS.md`).

## Who may call it

| Rule          | Value                       |
| ------------- | --------------------------- |
| Authenticated | No. Anyone, like `/health`. |
| Role          | None.                       |

## Request

```
GET /version
```

No query parameters and no body.

## Responses

### `200 OK`

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "commit": "e5f67fdc3f1d2a0b9c8e7d6f5a4b3c2d1e0f9a8b"
}
```

| Field    | Type   | Meaning                                                                                                                                                   |
| -------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `commit` | string | The full commit hash given to the image build as `GIT_COMMIT` (`deploy/compose.yaml`). `"unknown"` when the build was not given one, for example locally. |

Never in this answer: the environment, a setting or a secret.

## Errors

| Slug       | Status | `title`               | When                                    | Extra members |
| ---------- | ------ | --------------------- | --------------------------------------- | ------------- |
| `internal` | 500    | Internal server error | Unexpected server error. Safe to retry. | none          |
