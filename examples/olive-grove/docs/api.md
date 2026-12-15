# API

All requests and responses use JSON. Errors have the shape
`{ "error": "message" }`.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `health` | answers `{ "status": "ok" }` |
| POST | `batches` | registers a batch |
| GET | `batches` | lists batches, newest first |
| GET | `batches/:id` | returns one batch |
| POST | `batches/:id/corrections` | registers a correction |

Paths are given without the leading slash.

## Registering a batch

```
POST batches
{ "growerId": "G-0412", "plot": "north-terrace", "weightKg": 860 }
```

The answer is 201 with the stored record. A missing or invalid field gives
400 and names the field.

## Listing batches

`GET batches` accepts two optional query parameters: `growerId` and
`day` (in the form `2024-10-03`). Without them it returns the latest
fifty batches.
