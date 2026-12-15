# Instructions for agents

Reed Ledger keeps mooring bookings for a boat club. Read [the architecture notes](docs/architecture.md) before changing code.

## Environment

Requires Node 20

```
npm install
```

The service listens on port 4200.

## Checks

Run the suite before handing work back:

```
npm test
```

## Rules

- Branch off `main`; never commit to it directly.
- Keep booking rules in `src/bookings/`, not in the handlers.
- Ask a maintainer before changing the stored booking format.
