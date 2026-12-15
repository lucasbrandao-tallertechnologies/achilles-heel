# Architecture

Last updated: 2024-03-11

Olive Grove is one process with four parts. A request passes through them
in the order below.

## Components

- **Listener** (`src/server.js`): creates the HTTP server, reads the request
  body and hands it to the router.
- **Router** (`src/router.js`): maps a method and a path to a handler and
  answers 404 for anything else.
- **Batch handlers** (`src/batches/`): validate the input, apply the rules
  of the cooperative and build the response.
- **Store** (`src/store/`): appends batch records to a file of JSON lines
  and keeps an index by batch id in memory.

## Request flow

1. The listener receives the request and parses the body as JSON.
2. The router picks the handler.
3. The handler validates the batch and asks the store to save or read it.
4. The handler writes the response and one log line.

## Limits

The index is rebuilt from the file at start-up, so start-up time grows with
the number of batches. One season of the cooperative is about nine thousand
batches, which loads in under a second.
