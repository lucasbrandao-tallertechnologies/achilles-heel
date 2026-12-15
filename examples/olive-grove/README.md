# Olive Grove

Olive Grove is a small web service that records harvest batches for a growers' cooperative. Each time a grower delivers olives to the mill, the weighbridge clerk registers a batch: who delivered it, from which plot, how much it weighed and when it arrived.

The service is built on Node's own HTTP module and has no runtime dependencies beyond the standard library.

## Setup

Requires Node 18

Clone the repository and install the development tools:

```
npm install
```

## Running

Start the service, which listens on port 4100:

```
npm start
```

## Documents

- [Contributing](CONTRIBUTING.md): branch names, commit style and review.
- [Architecture](docs/architecture.md): the components and how a request flows.
- [API](docs/api.md): the endpoints.
- [Data model](docs/data-model.md): the fields of a batch record.
- [Operations](docs/operations.md): logs, configuration and rollback.
- [Decisions](docs/decisions.md): why the service is shaped the way it is.
- [Deploy guide](docs/deploy-guide.md): how a release reaches the mill office.

Licence: MIT
