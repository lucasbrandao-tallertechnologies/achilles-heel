# Decisions

## 1. One file as the ledger

Bookings are appended to a single file. The club has forty berths, so the
whole season fits in memory. Rejected: a separate storage server, which the
club has nobody to look after.

## 2. Nights, not hours

A booking covers whole nights. The warden assigns berths once a day, so a
finer unit would add rules without use.
