# Operations

How to keep Olive Grove running at the mill office.

## Logs

The service writes one line per request to standard output: time, method,
path, status and duration in milliseconds. Errors carry a stack trace on
the following lines. The office machine keeps fourteen days of output in
a `logs` folder beside the service.

## Configuration

Settings are read once at start-up from `config/service.json`.

| Key | Meaning | Default |
|---|---|---|
| `dataDir` | folder that holds the batch file | `data` |
| `logLevel` | `info` or `debug` | `info` |
| `maxBodyBytes` | largest accepted request body | 16384 |

Restart the service after changing a setting.

## Backups

Copy the batch file to the cooperative's shared drive at the end of each
working day. The file is append-only, so a copy taken while the service
runs is still valid up to its last complete line.

## Rollback

TBD
