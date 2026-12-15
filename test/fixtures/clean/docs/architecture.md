# Architecture

Last updated: 2026-05-20

Reed Ledger is one process with three parts.

## Components

- **Listener** (`src/server.js`): accepts requests and routes them.
- **Bookings** (`src/bookings/`): checks that the nights are free and that
  the boat fits the berth.
- **Ledger** (`src/ledger/`): appends bookings to a file and keeps an index
  by berth in memory.

## Request flow

1. The listener parses the request.
2. The bookings part applies the club rules.
3. The ledger saves the booking and the listener answers.
