import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, quote, slug } from '../src/core/text.js';
import { sortFindings, verdict } from '../src/core/report.js';
import { findWeakSpots } from '../src/core/index.js';

test('parse marks fenced code, front matter and headings', () => {
  const text = [
    '---', //               1
    'updated: 2026-01-02', // 2
    '---', //               3
    '# Title', //           4
    '', //                  5
    '```sh', //             6
    '# not a heading', //   7
    '```', //               8
    '## Setup ##', //       9
    '~~~', //              10
    '```', //              11
    '~~~', //              12
    '###### Deep', //      13
    '#hashtag', //         14
  ].join('\r\n');
  const doc = parse({ path: 'a.md', text, updated: '2026-01-02' });

  assert.equal(doc.path, 'a.md');
  assert.equal(doc.text, text);
  assert.equal(doc.updated, '2026-01-02');
  assert.equal(doc.lines.length, 14);
  assert.equal(doc.lines[1], 'updated: 2026-01-02');
  assert.equal(doc.frontMatterEnd, 3);
  assert.deepEqual(
    doc.inCode,
    [false, false, false, false, false, true, true, true, false, true, true, true, false, false],
  );
  assert.deepEqual(doc.headings, [
    { line: 4, level: 1, text: 'Title' },
    { line: 9, level: 2, text: 'Setup' },
    { line: 13, level: 6, text: 'Deep' },
  ]);
});

test('parse finds no front matter without a closing line', () => {
  assert.equal(parse({ path: 'a.md', text: '---\n# Title' }).frontMatterEnd, 0);
  assert.equal(parse({ path: 'a.md', text: '# Title\n---\nx\n---' }).frontMatterEnd, 0);
  assert.deepEqual(parse({ path: 'a.md', text: '' }).headings, []);
});

test('quote returns the trimmed line when it is short', () => {
  assert.equal(quote('  Requires Node 18  '), 'Requires Node 18');
  const exact = 'x'.repeat(120);
  assert.equal(quote(` ${exact} `, 50), exact);
});

test('quote returns a window around the index when the line is long', () => {
  const line = `${'a '.repeat(150)}Requires Node 18${' b'.repeat(150)}`;
  const index = line.indexOf('Requires');
  const quoted = quote(line, index);
  assert.ok(quoted.length <= 120);
  assert.ok(line.includes(quoted));
  assert.ok(quoted.includes('Requires Node 18'));

  const atEnd = quote(line, line.length - 1);
  assert.ok(atEnd.length <= 120);
  assert.ok(line.endsWith(atEnd));
  assert.ok(line.startsWith(quote(line)));
});

test('slug lowercases and joins with dashes', () => {
  assert.equal(slug('docs/architecture.md'), 'docs-architecture-md');
  assert.equal(slug('README.md'), 'readme-md');
  assert.equal(slug('_Docs/My File.MD'), 'docs-my-file-md');
});

test('findings sort by contradiction, severity, then id', () => {
  const findings = [
    { id: 'stale.placeholder.b-md', kind: 'stale', severity: 'low' },
    { id: 'missing.testing', kind: 'missing', severity: 'medium' },
    { id: 'stale.placeholder.a-md', kind: 'stale', severity: 'low' },
    { id: 'contradiction.package-manager', kind: 'contradiction', severity: 'high' },
    { id: 'stale.manifest.version', kind: 'stale', severity: 'medium' },
    { id: 'missing.zz', kind: 'missing', severity: 'high' },
    { id: 'contradiction.node-version', kind: 'contradiction', severity: 'high' },
  ];
  const before = findings.map((f) => f.id);
  assert.deepEqual(sortFindings(findings).map((f) => f.id), [
    'contradiction.node-version',
    'contradiction.package-manager',
    'missing.zz',
    'missing.testing',
    'stale.manifest.version',
    'stale.placeholder.a-md',
    'stale.placeholder.b-md',
  ]);
  assert.deepEqual(findings.map((f) => f.id), before);
});

test('verdict has three forms, singular and plural', () => {
  assert.equal(verdict(1, 5), 'Fix 1 contradiction before planning.');
  assert.equal(verdict(2, 0), 'Fix 2 contradictions before planning.');
  assert.equal(verdict(0, 1), 'Review 1 gap before planning.');
  assert.equal(verdict(0, 3), 'Review 3 gaps before planning.');
  assert.equal(verdict(0, 0), 'No weak spots found.');
});

test('the report has the agreed shape', () => {
  const doc = { path: 'a.md', text: '' };
  assert.deepEqual(Object.keys(findWeakSpots([doc])), ['project', 'summary', 'findings']);
  assert.deepEqual(Object.keys(findWeakSpots([doc]).summary), [
    'documents', 'missing', 'stale', 'contradictions', 'verdict',
  ]);
  assert.equal(findWeakSpots([doc]).project, 'unnamed');
  assert.equal(findWeakSpots([doc, doc], { project: 'olive-grove' }).project, 'olive-grove');
  assert.equal(findWeakSpots([doc, doc]).summary.documents, 2);
});
