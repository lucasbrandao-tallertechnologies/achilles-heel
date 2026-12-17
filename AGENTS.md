# Achilles Heel for agents

Achilles Heel checks a project's documents for what is missing, what is stale and what contradicts itself, and suggests builder agents. It is an MCP server over stdio and a command-line tool. Checks are deterministic: no LLM, no API key, no network, no score.

## Add it to Chiron

In the project, open Knowledge, then Sources, then MCPs, then Add MCP, then Add Custom MCP. Fill in the form:

| Field | Value |
|---|---|
| Display name | `Achilles Heel` |
| How to reach it | `Command` |
| Command | `npx` (the default) |
| Command arguments | `-y github:lucasbrandao-tallertechnologies/achilles-heel` |

Started with no arguments, the program is the MCP server. Node 18 or newer is required.

## Tools

Both tools take the same input.

```json
{
  "documents": [{ "path": "docs/setup.md", "text": "...", "updated": "2025-01-31" }],
  "root": "/absolute/or/relative/folder",
  "project": "name",
  "stale_after_days": 180
}
```

- `documents`: optional array of `{ path, text, updated? }`. `path` is relative to the project root with forward slashes. `text` is the full text. `updated` is optional, `YYYY-MM-DD`, used only when the text has no date of its own. A `package.json` at the root path `package.json` is read as the manifest, not as a document to check.
- `root`: optional folder the server reads itself. Relative paths resolve against the server's working directory.
- `project`: optional name shown in the report. Default: the base name of `root`; `unnamed` when only `documents` are given.
- `stale_after_days`: optional number, default 180. A document whose date is older than this is stale.
- `documents` wins over `root` when both are given. When neither is given the tool returns an error result (`isError: true`) that names both fields; call again with one of them.

### find_weak_spots

What a project's documents are missing, what is stale and what contradicts itself. Call it before planning a milestone, and again after documents change.

### suggest_agents

Which builder agents the project needs. Call it before planning a milestone, and again after documents change. It runs the same checks, so each agent lists the findings it must wait for.

### Output

Each result has two text content items and `structuredContent`. The first text item is a short Markdown rendering to show the person. The second is the JSON below, also in `structuredContent`.

`find_weak_spots` JSON:

```json
{
  "project": "olive-grove",
  "summary": { "documents": 7, "missing": 3, "stale": 2, "contradictions": 2, "verdict": "Fix 2 contradictions before planning." },
  "findings": [
    {
      "id": "contradiction.node-version",
      "kind": "contradiction",
      "severity": "high",
      "title": "Two Node versions are documented",
      "evidence": [{ "path": "CONTRIBUTING.md", "line": 7, "quote": "Use Node 20 or newer" }],
      "fix": "Decide the Node version, state it once, and link to it from the other file.",
      "who_can_fix": "person"
    }
  ]
}
```

`suggest_agents` JSON:

```json
{
  "project": "olive-grove",
  "detected": { "languages": ["JavaScript"], "frameworks": [], "has_tests": false, "has_frontend": false, "docs_heavy": false },
  "agents": [
    {
      "name": "builder",
      "role": "Writes the code for one work order at a time.",
      "instructions": "...",
      "model_tier": "medium",
      "tier_reason": "...",
      "wait_for": ["contradiction.node-version"]
    }
  ],
  "notes": ["no test setup found, so no test builder suggested"]
}
```

## Passing documents when you cannot read files

Inside Chiron you may only have documents you read through Chiron. Pass each one in `documents` with its path and full text. Do not shorten the text: line numbers in the evidence count from the first line you pass. Use `root` only when the server runs where the folder is.

## Reading the result

- `kind`: `contradiction` (two documents disagree), `missing` (something is not there or points nowhere), `stale` (an old date, a placeholder, or a document that disagrees with `package.json`). Contradictions come first in the list.
- `severity`: `high` means do not build on it yet; every contradiction is high. `medium` is a gap that slows or misleads work. `low` is tidying.
- `who_can_fix`: `person` needs a decision or knowledge only a person has. `agent` is mechanical and a builder agent can do it.
- `evidence`: path, line and a short quote for each place that backs the finding.
- `missing.agent-instructions` and `missing.testing` have no evidence lines, because they report something that is absent. Their `title` says where the tool looked: file names and headings, in parentheses. Show that to the person.
- `summary.verdict` is the one-line state. There is no numeric score.

## What to do with the result

1. Show the person the top findings, high severity first, with the evidence and the fix.
2. Propose the fixes as the first work order, before any feature work. Give the `agent` ones to the suggested docs-keeper and ask the person for the `person` ones.
3. Do not plan on top of an unresolved high-severity contradiction without saying so. Name the contradiction and which plan items depend on it.
4. After the documents change, call the tool again and show what is gone and what is new.

## Command line

```sh
npx -y github:lucasbrandao-tallertechnologies/achilles-heel demo
npx -y github:lucasbrandao-tallertechnologies/achilles-heel scan <folder>
```

- `demo`: runs on the bundled sample project `olive-grove` and prints the report and the suggested agents as plain text.
- `scan <folder>`: the same for a real folder. It reads `.md`, `.mdx`, `.txt` and `package.json`, skips `node_modules`, `.git`, `dist`, `build`, `out` and `coverage`, and changes nothing.
- `--json`: prints one JSON object instead of text: `{ project, summary, findings, detected, agents, notes }`, the fields of both tools together.
- `--strict`: exit code 1 when a finding has high severity. Without it the exit code is 0 for every successful run.
- `--help`: prints the usage and exits 0.
- A usage error (unknown command or flag, missing or unreadable folder) prints the usage to stderr and exits 2.
- Colour only when stdout is a terminal and `NO_COLOR` is not set.

## Working on this repository

- Plain JavaScript, ES modules, Node 18 or newer. No build step, no TypeScript.
- `src/core` is pure: documents in, report out. Reading files is `src/load.js`, printing is `src/render.js` and `src/cli.js`, the server is `src/server.js`.
- Pass `options.now` (today's date) on every call to `findWeakSpots` and `suggestAgents`. Without it the stale-date check is skipped silently.
- Run `npm test` before you say you are done. Do not weaken a test to make it pass.
- Write prose one line per paragraph and one line per list item. Do not hard-wrap.

<!-- chiron-memory:start -->
# Project memory (chiron-memory)

This project uses chiron-memory: `chiron-memory/` holds atomic knowledge items
(decisions, conventions, gotchas) that future sessions retrieve. The
`chiron-memory` skill defines the format.

- **Before working**: search the project memory — it may already have the
  answer. Use the memory MCP tools when available (`memory_search`,
  `memory_canonical`), else `chiron-memory search "<topic>"`. Always do
  this, even when the task seems obvious.
- **When you learn something** (a decision with its why, a gotcha, a
  convention): record it in its type's file under `chiron-memory/` right then,
  in the What · Why · Where · Learned format. Don't leave it for the end.
- **Before finishing**: if you touched behavior/architecture and recorded
  nothing, record what you learned. Validate with `chiron-memory check`
  when that CLI is installed.
- Never use `chiron-memory/` as a journal or changelog — durable, reusable
  knowledge only.
<!-- chiron-memory:end -->
