# Decisions

A short log of choices that shaped the service, newest last.

## 1. No runtime dependencies

The service uses only the standard library. The cooperative has no
full-time maintainer, and a service without dependencies needs no
upgrades between seasons. Rejected: a routing library, which would have
saved about eighty lines.

## 2. Append-only batch file

Batches are appended to a single file of JSON lines. A correction is a new
record that names the batch it replaces. This keeps a full history for the
yearly audit. Rejected: editing records in place, which loses the history.

## 3. Weights in whole kilograms

The weighbridge reports whole kilograms, so the service stores integers.
Rejected: decimal weights, which would suggest a precision the scale does
not have.
