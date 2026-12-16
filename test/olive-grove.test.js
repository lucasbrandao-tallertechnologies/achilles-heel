import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { findWeakSpots, suggestAgents } from '../src/core/index.js';
import { loadDocuments } from '../src/load.js';

const root = fileURLToPath(new URL('../examples/olive-grove', import.meta.url));
const options = { project: 'olive-grove', now: '2026-06-01' };

const documents = await loadDocuments(root);
const report = findWeakSpots(documents, options);

const linesOf = (path) => {
  const doc = documents.find((d) => d.path === path);
  assert.ok(doc, `document ${path} was not loaded`);
  return doc.text.split(/\r?\n/);
};

// 1-based number of the only line whose trimmed text equals `text`.
const lineNumber = (path, text) => {
  const lines = linesOf(path);
  const hits = lines.flatMap((line, i) => (line.trim() === text ? [i + 1] : []));
  assert.equal(hits.length, 1, `expected exactly one "${text}" line in ${path}`);
  return hits[0];
};

const finding = (id) => {
  const found = report.findings.find((f) => f.id === id);
  assert.ok(found, `finding ${id} is missing`);
  return found;
};

const assertContradiction = (id, expected) => {
  const found = finding(id);
  assert.equal(found.kind, 'contradiction');
  assert.equal(found.severity, 'high');
  assert.equal(found.who_can_fix, 'person');
  assert.equal(found.evidence.length, expected.length);
  for (const [path, text] of expected) {
    const line = lineNumber(path, text);
    const item = found.evidence.find((e) => e.path === path);
    assert.ok(item, `${id} has no evidence from ${path}`);
    assert.equal(item.line, line);
    assert.equal(item.quote, text);
    assert.equal(item.quote, linesOf(path)[line - 1].trim());
  }
};

test('the sample holds exactly seven documents', () => {
  assert.deepEqual(
    documents.map((d) => d.path),
    [
      'CONTRIBUTING.md',
      'README.md',
      'docs/api.md',
      'docs/architecture.md',
      'docs/data-model.md',
      'docs/decisions.md',
      'docs/operations.md',
    ],
  );
});

test('the findings are exactly the planted weak spots, in order', () => {
  assert.deepEqual(
    report.findings.map((f) => f.id),
    [
      'contradiction.node-version',
      'contradiction.package-manager',
      'missing.agent-instructions',
      'missing.broken-link.readme-md',
      'missing.testing',
      'stale.old-date.docs-architecture-md',
      'stale.placeholder.docs-operations-md',
    ],
  );
});

test('the summary counts the findings and gives the verdict', () => {
  assert.equal(report.project, 'olive-grove');
  assert.deepEqual(report.summary, {
    documents: 7,
    missing: 3,
    stale: 2,
    contradictions: 2,
    verdict: 'Fix 2 contradictions before planning.',
  });
});

test('the Node version contradiction cites both lines', () => {
  assertContradiction('contradiction.node-version', [
    ['README.md', 'Requires Node 18'],
    ['CONTRIBUTING.md', 'Use Node 20 or newer'],
  ]);
});

test('the package manager contradiction cites both install lines', () => {
  assertContradiction('contradiction.package-manager', [
    ['README.md', 'npm install'],
    ['CONTRIBUTING.md', 'pnpm install'],
  ]);
});

test('the broken link finding cites the README and the missing target', () => {
  const found = finding('missing.broken-link.readme-md');
  assert.equal(found.who_can_fix, 'agent');
  assert.equal(found.severity, 'medium');
  assert.equal(found.evidence.length, 1);
  assert.equal(found.evidence[0].path, 'README.md');
  assert.ok(found.evidence[0].quote.includes('docs/deploy-guide.md'));
});

test('the missing categories have no evidence and say what was looked for', () => {
  const testing = finding('missing.testing');
  assert.deepEqual(testing.evidence, []);
  assert.ok(testing.title.toLowerCase().includes('how to test it'), testing.title);
  assert.match(testing.title, /\btesting\b/i);
  assert.match(testing.title, /\btests\b/i);

  const agents = finding('missing.agent-instructions');
  assert.deepEqual(agents.evidence, []);
  assert.ok(agents.title.toLowerCase().includes('agent instructions'), agents.title);
  assert.match(agents.title, /\bagents\b/i);
  assert.match(agents.title, /\bclaude\b/i);
});

test('the old date finding cites the architecture document', () => {
  const found = finding('stale.old-date.docs-architecture-md');
  assert.equal(found.severity, 'low');
  assert.equal(found.evidence.length, 1);
  assert.equal(found.evidence[0].path, 'docs/architecture.md');
  assert.equal(found.evidence[0].quote, 'Last updated: 2024-03-11');
  assert.equal(
    found.evidence[0].line,
    lineNumber('docs/architecture.md', 'Last updated: 2024-03-11'),
  );
});

test('the placeholder finding cites the rollback line', () => {
  const found = finding('stale.placeholder.docs-operations-md');
  assert.equal(found.evidence.length, 1);
  assert.equal(found.evidence[0].path, 'docs/operations.md');
  assert.equal(found.evidence[0].line, lineNumber('docs/operations.md', 'TBD'));
  assert.equal(found.evidence[0].quote, 'TBD');
});

test('every finding has the contract shape and verbatim evidence', () => {
  for (const found of report.findings) {
    assert.deepEqual(
      Object.keys(found).sort(),
      ['evidence', 'fix', 'id', 'kind', 'severity', 'title', 'who_can_fix'],
      `${found.id} has unexpected keys`,
    );
    assert.equal(typeof found.fix, 'string');
    assert.ok(found.fix.trim().length > 0, `${found.id} has an empty fix`);
    assert.ok(['agent', 'person'].includes(found.who_can_fix));
    assert.ok(Array.isArray(found.evidence));
    for (const item of found.evidence) {
      assert.ok(item.quote.length <= 120, `${found.id}: quote longer than 120`);
      const cited = linesOf(item.path)[item.line - 1];
      assert.equal(typeof cited, 'string', `${found.id}: line ${item.line} is not in ${item.path}`);
      assert.ok(cited.includes(item.quote), `${found.id}: quote is not on the cited line`);
    }
  }
});

test('two runs give the same report', () => {
  assert.deepEqual(findWeakSpots(documents, options), report);
});

// Work orders 2 and 3 copy this output into the README and the landing page.
test('the whole olive-grove output is the one pinned before the precision pass', async () => {
  const pinned = JSON.parse(await readFile(new URL('./fixtures/olive-grove-report.json', import.meta.url), 'utf8'));
  assert.deepEqual(findWeakSpots(documents, options), pinned.weakSpots);
  assert.deepEqual(suggestAgents(documents, options), pinned.agents);
});
