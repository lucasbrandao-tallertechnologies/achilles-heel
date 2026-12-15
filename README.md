<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme-banner-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/readme-banner-light.png">
    <img alt="Achilles Heel. Find your project's weak spot before your agents do." src="docs/assets/readme-banner-light.png">
  </picture>
</h1>

Achilles Heel checks a project's documents before agents build on them: what is missing, what is stale and what contradicts itself. Achilles was Chiron's student, and one unguarded spot undid him.

Work in progress, built with [Chiron](https://taller.us/) for the Chiron Challenge, December 2026. See [Status](#status) for what works today.

## What it finds

The sample project in `examples/olive-grove` has seven documents and seven weak spots. Every finding comes with its evidence, a one-sentence fix and who can fix it.

![The report on the sample project. The verdict reads: Fix 2 contradictions before planning. It counts 2 contradictions, 3 missing and 2 stale. Two findings are shown: two Node versions are documented, and two package managers are documented, each with the file and line of both statements.](docs/assets/readme-report.png)

The seven findings:

| Kind | Finding |
|---|---|
| Contradiction | Two Node versions are documented: Node 18 in the README, Node 20 in the contributing guide |
| Contradiction | Two package managers are documented: npm and pnpm |
| Missing | Nothing says how to test it |
| Missing | No instructions for agents |
| Missing | A link to a deploy guide that does not exist |
| Stale | An architecture note last updated in March 2024 |
| Stale | An operations section that only says TBD |

It also suggests the builder agents the project needs: for the sample, a reviewer, a builder and a documents keeper, each with a model size and the findings it should wait for.

## How it works

- No LLM inside. The checks are deterministic: the same documents give the same report.
- No API key.
- No network calls.

## Status

| Part | State |
|---|---|
| Core library: the checks and the agent suggestions | Done, 71 tests |
| Sample project with planted weak spots | Done |
| Command line: one command to run it on the sample or on your own folder | In progress |
| MCP server, to add it to Chiron as a custom MCP | In progress |
| Landing page | In progress |

## Run the tests

You need Node 18 or newer. There are no dependencies to install.

```sh
git clone https://github.com/lucasbrandao-tallertechnologies/achilles-heel.git
```

```sh
cd achilles-heel
```

```sh
npm test
```

## Licence

MIT
