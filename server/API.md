# HackSofia API

## Errors

API errors return a JSON object with a stable `error` code and a human-readable `message`. Schema validation errors also include `fields`.

```json
{
  "error": "validation_failed",
  "message": "The request is invalid.",
  "fields": { "members.0.name": "too_short" }
}
```

Field paths use dots for nesting and numeric array indexes. An empty path refers to the whole value being validated. Field codes are `too_short`, `too_long`, `unknown_field`, and `invalid`.

| HTTP status | Code                | When it occurs                                                                                  |
| ----------- | ------------------- | ----------------------------------------------------------------------------------------------- |
| 400         | `validation_failed` | Schema validation failed or the JSON body is malformed. Malformed JSON responses omit `fields`. |
| 404         | `not_found`         | An API route or resource was not found.                                                         |
| 413         | `payload_too_large` | The JSON body exceeds 100 KB (102,400 bytes).                                                   |
| 500         | `internal_error`    | An unexpected error occurred. The response message is generic.                                  |

## `GET /api/health`

- Access is public.
- No request body or parameters are required.
- Returns `200 OK` with `{"status":"ok"}` when PostgreSQL responds.
- Returns `503 Service Unavailable` with `{"error":"database_unavailable","message":"The database is temporarily unavailable."}` when the database check fails.
