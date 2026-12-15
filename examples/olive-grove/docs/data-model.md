# Data model

The service stores one kind of record: the harvest batch.

## Batch fields

| Field | Type | Notes |
|---|---|---|
| `id` | string | assigned by the service, for example `B-000127` |
| `growerId` | string | the grower's membership number |
| `plot` | string | the plot name as registered with the cooperative |
| `weightKg` | integer | net weight in whole kilograms, above zero |
| `receivedAt` | string | arrival time in UTC, ISO 8601 |
| `replaces` | string or null | id of the batch this record corrects |

## Rules

- `growerId` and `plot` are required and are stored as given.
- `weightKg` must be between 1 and 30000.
- `receivedAt` is set by the service, never by the caller.
- A batch that has been replaced is left out of listings but stays in the
  file.

## Example

```
{ "id": "B-000127", "growerId": "G-0412", "plot": "north-terrace",
  "weightKg": 860, "receivedAt": "2024-10-03T08:15:00Z", "replaces": null }
```
