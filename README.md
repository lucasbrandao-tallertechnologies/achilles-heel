<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme-banner-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/readme-banner-light.png">
    <img alt="Achilles Heel. Find your project's weak spot before your agents do." src="docs/assets/readme-banner-light.png">
  </picture>
</h1>

Achilles Heel is an MCP server and command-line tool that checks a project's documents before agents build on them: what is missing, what is stale and what contradicts itself. Achilles was Chiron's student, and one unguarded spot undid him.

[Landing page](https://lucasbrandao-tallertechnologies.github.io/achilles-heel/) | [Add it to Chiron](#add-it-to-chiron)

If you are an agent, read [AGENTS.md](AGENTS.md).

## Try it

```sh
npx -y github:lucasbrandao-tallertechnologies/achilles-heel demo
```

It runs on a small sample project that ships with the tool and prints its report as plain text. The picture below shows the same findings. You need Node 18 or newer. No LLM inside, no API key, no network calls.

## What it finds

The sample project has seven documents and seven weak spots. Every finding comes with its evidence, a one-sentence fix and who can fix it.

[![The report on the sample project. The verdict reads: Fix 2 contradictions before planning. It counts 2 contradictions, 3 missing and 2 stale. Two findings are shown. Two Node versions are documented: Node 20 in CONTRIBUTING.md line 7, Node 18 in README.md line 9. Two package managers are documented: pnpm install in CONTRIBUTING.md line 10, npm install in README.md line 14.](docs/assets/readme-report.png)](https://lucasbrandao-tallertechnologies.github.io/achilles-heel/)

<details>
<summary>The full output of the demo command</summary>

```text
Achilles Heel report for olive-grove

Fix 2 contradictions before planning.

Documents       7
Contradictions  2
Missing         3
Stale           2

Findings

contradiction.node-version
  Title        Two Node versions are documented
  Kind         contradiction, high severity
  Fix          Decide the Node version, state it once, and link to it from the other file.
  Who can fix  person
  Evidence     CONTRIBUTING.md:7  Use Node 20 or newer
               README.md:9        Requires Node 18

contradiction.package-manager
  Title        Two package managers are documented
  Kind         contradiction, high severity
  Fix          Decide the package manager, state it once, and use it in every command.
  Who can fix  person
  Evidence     CONTRIBUTING.md:10  pnpm install
               README.md:14        npm install

missing.agent-instructions
  Title        Nothing covers agent instructions (looked for files named agents, claude, gemini, copilot-instructions; headings "agent instructions", "instructions for agents")
  Kind         missing, medium severity
  Fix          Add an AGENTS.md with the instructions coding agents must follow.
  Who can fix  person
  Evidence     none; the title says where the tool looked

missing.broken-link.readme-md
  Title        README.md has 1 broken link
  Kind         missing, medium severity
  Fix          Point the link at an existing document or remove it.
  Who can fix  agent
  Evidence     README.md:33  - [Deploy guide](docs/deploy-guide.md): how a release reaches the mill office.

missing.testing
  Title        Nothing says how to test it (looked for files named testing, tests; headings "test", "tests", "testing")
  Kind         missing, medium severity
  Fix          Add a testing section with the command that runs the tests.
  Who can fix  person
  Evidence     none; the title says where the tool looked

stale.old-date.docs-architecture-md
  Title        docs/architecture.md was last updated on 2024-03-11, 1010 days ago
  Kind         stale, low severity
  Fix          Review the document and update its date, or remove what no longer holds.
  Who can fix  person
  Evidence     docs/architecture.md:3  Last updated: 2024-03-11

stale.placeholder.docs-operations-md
  Title        docs/operations.md has 1 placeholder
  Kind         stale, low severity
  Fix          Fill in each placeholder or remove the section.
  Who can fix  person
  Evidence     docs/operations.md:27  TBD

Suggested agents

Languages    JavaScript
Frameworks   none
Tests found  no

reviewer
  Role          Checks each change against what the documents say.
  Model tier    large (Review is judgment: it decides whether a change matches what the documents say.)
  Instructions  You review changes to olive-grove. Read the project's documents first, then the change. Say whether the change matches what the documents say, and name the document and line when it does not. Do not edit code or documents yourself.
  Wait for      contradiction.node-version, contradiction.package-manager

builder
  Role          Writes the code for one work order at a time.
  Model tier    medium (Building from a clear work order needs care more than judgment.)
  Instructions  You build olive-grove in JavaScript. Read the setup and run instructions and the work order before you write code. Build what the work order asks for and nothing else. Do not change the documents; when they disagree with the work order, stop and ask.
  Wait for      contradiction.node-version, contradiction.package-manager

docs-keeper
  Role          Keeps the documents tidy.
  Model tier    small (The work is mechanical: fixing links, updating dates, removing placeholders.)
  Instructions  You keep the documents of olive-grove tidy. Read the weak spot report first. Fix broken links, update dates and remove placeholders. Do not decide between two documents that disagree; leave that to a person.
  Wait for      none

Notes
  no test setup found, so no test builder suggested
```

</details>

## Add it to Chiron

In your project, open Knowledge, then Sources, then MCPs, then Add MCP, then Add Custom MCP. Fill in the form.

| Field | Value |
|---|---|
| Display name | `Achilles Heel` |
| How to reach it | `Command` |
| Command | `npx` (the default) |
| Command arguments | `-y github:lucasbrandao-tallertechnologies/achilles-heel` |

Then tell the architect:

```text
Run Achilles Heel on this project before we plan.
```

## Run it on your own folder

```sh
npx -y github:lucasbrandao-tallertechnologies/achilles-heel scan <folder>
```

It reads the documents in that folder and prints the same kind of report. It changes nothing.

## The two tools

| Tool | What it tells you |
|---|---|
| `find_weak_spots` | What a project's documents are missing, what is stale and what contradicts itself. Every finding comes with its evidence, a one-sentence fix and who can fix it. |
| `suggest_agents` | Which builder agents the project needs. |

Schemas and when to call each one are in [AGENTS.md](AGENTS.md).

## How it works

- No LLM inside. The checks are deterministic: the same documents give the same report.
- No API key.
- No network calls.

## Built with Chiron

Made for the Chiron Challenge, December 2026. Work in progress.

## Licence

MIT
