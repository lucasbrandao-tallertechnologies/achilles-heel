import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findWeakSpots } from '../src/core/index.js';
import { CATEGORIES } from '../src/core/missing.js';

const NOW = '2026-06-01';
const daysBefore = (days) => new Date(Date.parse(NOW) - days * 86400000).toISOString().slice(0, 10);

const ids = (report) => report.findings.map((f) => f.id);
const withPrefix = (report, prefix) => report.findings.filter((f) => f.id.startsWith(prefix));
const byId = (report, id) => {
  const found = report.findings.find((f) => f.id === id);
  assert.ok(found, `finding ${id} is missing`);
  return found;
};

test('an empty list reports the eight missing categories', () => {
  const report = findWeakSpots([]);
  assert.deepEqual(ids(report), [
    'missing.agent-instructions',
    'missing.architecture',
    'missing.conventions',
    'missing.decisions',
    'missing.overview',
    'missing.run',
    'missing.setup',
    'missing.testing',
  ]);
  assert.deepEqual(CATEGORIES.map((c) => c.id), [
    'overview', 'setup', 'run', 'testing', 'architecture', 'conventions', 'decisions', 'agent-instructions',
  ]);
  for (const category of CATEGORIES) {
    const found = byId(report, `missing.${category.id}`);
    assert.deepEqual(found.evidence, []);
    assert.ok(found.title.includes(category.label), found.title);
    for (const stem of category.files) assert.ok(found.title.includes(stem), found.title);
    for (const phrase of category.headings) assert.ok(found.title.includes(`"${phrase}"`), found.title);
  }
  assert.equal(
    byId(report, 'missing.testing').title,
    'Nothing says how to test it (looked for files named testing, tests; headings "test", "tests", "testing")',
  );
  assert.equal(report.summary.missing, 8);
  assert.equal(report.summary.verdict, 'Review 8 gaps before planning.');
});

test('a category is covered by a file name or by whole words in a heading', () => {
  const missing = (documents) => ids(findWeakSpots(documents)).filter((id) => id.startsWith('missing.'));
  assert.ok(!missing([{ path: 'docs/TESTING.md', text: 'How we test.\n' }]).includes('missing.testing'));
  assert.ok(!missing([{ path: 'notes.md', text: '## Running the Tests\n\nSee below.\n' }]).includes('missing.testing'));
  assert.ok(missing([{ path: 'notes.md', text: '## Contest rules\n\nSee below.\n' }]).includes('missing.testing'));
  // A heading inside fenced code is not a heading.
  assert.ok(missing([{ path: 'notes.md', text: '```\n## Tests\n```\n' }]).includes('missing.testing'));
});

test('a date is stale only when it is more than staleAfterDays old', () => {
  const dated = (days) => [{ path: 'docs/a.md', text: `# A\n\nLast updated: ${daysBefore(days)}\n\nText.\n` }];
  const oldDate = (days, options) => withPrefix(findWeakSpots(dated(days), { now: NOW, ...options }), 'stale.old-date');

  assert.deepEqual(oldDate(181), [
    {
      id: 'stale.old-date.docs-a-md',
      kind: 'stale',
      severity: 'low',
      title: `docs/a.md was last updated on ${daysBefore(181)}, 181 days ago`,
      evidence: [{ path: 'docs/a.md', line: 3, quote: `Last updated: ${daysBefore(181)}` }],
      fix: 'Review the document and update its date, or remove what no longer holds.',
      who_can_fix: 'person',
    },
  ]);
  assert.deepEqual(oldDate(180), []);
  assert.deepEqual(oldDate(179), []);

  assert.equal(oldDate(31, { staleAfterDays: 30 }).length, 1);
  assert.deepEqual(oldDate(30, { staleAfterDays: 30 }), []);
  assert.deepEqual(oldDate(29, { staleAfterDays: 30 }), []);

  // `now` may be a Date, at any time of that UTC day.
  assert.equal(oldDate(181, { now: new Date(`${NOW}T23:59:00Z`) }).length, 1);
  assert.deepEqual(oldDate(180, { now: new Date(`${NOW}T23:59:00Z`) }), []);
});

test('the date comes from front matter, a dated line or the updated field', () => {
  const old = daysBefore(400);
  const documents = [
    { path: 'front.md', text: `---\ntitle: Front\nupdated: ${old}\n---\n# Front\n\nText.\n` },
    { path: 'last.md', text: `# Last\n\nLast updated: ${old}\n` },
    { path: 'line.md', text: `# Line\n\nUpdated: ${old}\n` },
    { path: 'field.md', text: '# Field\n\nText.\n', updated: old },
    { path: 'date-field.md', text: '# Field\n\nText.\n', updated: new Date(`${old}T12:00:00Z`) },
    // Front matter is read first, so the fresh date wins over the old line.
    { path: 'fresh.md', text: `---\ndate: ${daysBefore(3)}\n---\n# Fresh\n\nUpdated: ${old}\n` },
    { path: 'undated.md', text: '# Undated\n\nWritten in 2019.\n' },
  ];
  const found = withPrefix(findWeakSpots(documents, { now: NOW }), 'stale.old-date');
  assert.deepEqual(
    found.map((f) => [f.id, f.evidence]),
    [
      ['stale.old-date.date-field-md', [{ path: 'date-field.md', line: 1, quote: '# Field' }]],
      ['stale.old-date.field-md', [{ path: 'field.md', line: 1, quote: '# Field' }]],
      ['stale.old-date.front-md', [{ path: 'front.md', line: 3, quote: `updated: ${old}` }]],
      ['stale.old-date.last-md', [{ path: 'last.md', line: 3, quote: `Last updated: ${old}` }]],
      ['stale.old-date.line-md', [{ path: 'line.md', line: 3, quote: `Updated: ${old}` }]],
    ],
  );
  for (const f of found) assert.ok(f.title.endsWith(`was last updated on ${old}, 400 days ago`), f.title);
});

test('without now there is no old-date finding', () => {
  const documents = [{ path: 'a.md', text: '# A\n\nLast updated: 2001-01-01\n', updated: '2001-01-01' }];
  assert.deepEqual(withPrefix(findWeakSpots(documents), 'stale.old-date'), []);
});

test('each placeholder kind is flagged on its line', () => {
  const text = [
    '# Guide', //                1
    '', //                       2
    'TODO write this', //        3
    '', //                       4
    '## Plan', //                5
    'The date is TBD.', //       6
    '## Fix', //                 7
    'FIXME: wrong numbers', //   8
    '## Later', //               9
    'Coming Soon', //            10
    '## Empty', //               11
    '', //                       12
    '## Parent', //              13
    '### Child', //              14
    'Text, with a todo in lower case.', // 15
    '```', //                    16
    'TODO inside code', //       17
    '## Not a heading', //       18
    '```', //                    19
    '## Last', //                20
    '', //                       21
  ].join('\n');
  const found = withPrefix(findWeakSpots([{ path: 'docs/guide.md', text }]), 'stale.placeholder');
  assert.deepEqual(found, [
    {
      id: 'stale.placeholder.docs-guide-md',
      kind: 'stale',
      severity: 'low',
      title: 'docs/guide.md has 6 placeholders',
      evidence: [
        { path: 'docs/guide.md', line: 3, quote: 'TODO write this' },
        { path: 'docs/guide.md', line: 6, quote: 'The date is TBD.' },
        { path: 'docs/guide.md', line: 8, quote: 'FIXME: wrong numbers' },
        { path: 'docs/guide.md', line: 10, quote: 'Coming Soon' },
        { path: 'docs/guide.md', line: 11, quote: '## Empty' },
        { path: 'docs/guide.md', line: 20, quote: '## Last' },
      ],
      fix: 'Fill in each placeholder or remove the section.',
      who_can_fix: 'person',
    },
  ]);
});

test('a document without placeholders has no placeholder finding', () => {
  const text = '# Guide\n\n## Parent\n### Child\nText.\n\n```\nTBD\n```\n';
  assert.deepEqual(withPrefix(findWeakSpots([{ path: 'a.md', text }]), 'stale.placeholder'), []);
});

const manifestText = (version, node) =>
  `{\n  "name": "sample",\n  "version": "${version}",\n  "engines": { "node": "${node}" }\n}\n`;

test('a Node version that differs from package.json engines is a manifest finding', () => {
  const readme = { path: 'README.md', text: '# Sample\n\nRequires Node 18.\n' };
  const report = findWeakSpots([readme, { path: 'package.json', text: manifestText('1.0.0', '>=20') }]);
  assert.deepEqual(withPrefix(report, 'stale.manifest'), [
    {
      id: 'stale.manifest.node-version',
      kind: 'stale',
      severity: 'medium',
      title: 'The documents and package.json disagree on the Node version',
      evidence: [
        { path: 'README.md', line: 3, quote: 'Requires Node 18.' },
        { path: 'package.json', line: 4, quote: '"engines": { "node": ">=20" }' },
      ],
      fix: 'Update the document to match package.json.',
      who_can_fix: 'agent',
    },
  ]);

  const agreeing = findWeakSpots([readme, { path: 'package.json', text: manifestText('1.0.0', '>=18.12') }]);
  assert.deepEqual(withPrefix(agreeing, 'stale.manifest'), []);
});

test('a version line that differs from package.json version is a manifest finding', () => {
  const readme = { path: 'README.md', text: '# Sample\n\nCurrent version: 1.2.0\n' };
  const report = findWeakSpots([readme, { path: 'package.json', text: manifestText('1.3.0', '>=18') }]);
  const found = withPrefix(report, 'stale.manifest');
  assert.deepEqual(found.map((f) => [f.id, f.kind, f.severity, f.who_can_fix]), [
    ['stale.manifest.version', 'stale', 'medium', 'agent'],
  ]);
  assert.deepEqual(found[0].evidence, [
    { path: 'README.md', line: 3, quote: 'Current version: 1.2.0' },
    { path: 'package.json', line: 3, quote: '"version": "1.3.0",' },
  ]);

  const agreeing = findWeakSpots([readme, { path: 'package.json', text: manifestText('1.2.0', '>=18') }]);
  assert.deepEqual(withPrefix(agreeing, 'stale.manifest'), []);
});

test('only a valid root package.json is compared, and every entry is counted', () => {
  const readme = { path: 'README.md', text: '# Sample\n\nRequires Node 18.\nVersion: 1.2.0\n' };
  const nested = findWeakSpots([readme, { path: 'packages/a/package.json', text: manifestText('9.9.9', '>=20') }]);
  assert.deepEqual(withPrefix(nested, 'stale.manifest'), []);
  assert.equal(nested.summary.documents, 2);

  const invalid = findWeakSpots([readme, { path: 'package.json', text: '{ "engines": { "node": ">=20" }' }]);
  assert.deepEqual(withPrefix(invalid, 'stale.manifest'), []);
  assert.equal(invalid.summary.documents, 2);

  // package.json is not a document: nothing in it is read as a fact or a category.
  const manifestOnly = findWeakSpots([{ path: 'package.json', text: manifestText('1.0.0', '>=20') }]);
  assert.equal(manifestOnly.summary.documents, 1);
  assert.equal(manifestOnly.findings.length, 8);
});

test('only relative links to documents that are not in the set are broken', () => {
  const text = [
    '# Guide', //                                            1
    '', //                                                   2
    'See [setup](setup.md) and [the readme](../README.md).', // 3
    'See [install](setup.md#install) and [query](setup.md?plain=1).', // 4
    'See [the site](https://example.com/missing.md) and [mail](mailto:a@example.com).', // 5
    'See [the top](#top), ![a picture](diagram.png) and [the code](../src/index.js).', // 6
    'See [outside](../../other/notes.md) and [absolute](/docs/none.md).', // 7
    'See [gone](gone.md) for more.', //                      8
    '```', //                                                9
    '[in code](nope.md)', //                                 10
    '```', //                                                11
    'See [setup](setup.md), [lost](../missing.md#part) and [text](notes.txt).', // 12
  ].join('\n');
  const documents = [
    { path: 'README.md', text: '# Readme\n\nSee [the guide](docs/guide.md).\n' },
    { path: 'docs/guide.md', text },
    { path: 'docs/setup.md', text: '# Setup\n\nText.\n' },
  ];
  assert.deepEqual(withPrefix(findWeakSpots(documents), 'missing.broken-link'), [
    {
      id: 'missing.broken-link.docs-guide-md',
      kind: 'missing',
      severity: 'medium',
      title: 'docs/guide.md has 3 broken links',
      evidence: [
        { path: 'docs/guide.md', line: 8, quote: 'See [gone](gone.md) for more.' },
        { path: 'docs/guide.md', line: 12, quote: 'See [setup](setup.md), [lost](../missing.md#part) and [text](notes.txt).' },
        { path: 'docs/guide.md', line: 12, quote: 'See [setup](setup.md), [lost](../missing.md#part) and [text](notes.txt).' },
      ],
      fix: 'Point the link at an existing document or remove it.',
      who_can_fix: 'agent',
    },
  ]);
});

// Triggers every check, the two manifest ones included.
const MESSY = [
  {
    path: 'README.md',
    text: [
      '# Messy',
      '',
      'Requires Node 18. Version: 0.9.0',
      'Version: 0.9.0',
      'Install with `npm install` and test with `npm test`.',
      'The server listens on port 3000. The default branch is `main`.',
      'License: MIT',
      `${'This line is padded so that the link sits far from its start. '.repeat(4)}See [the plan](docs/plan.md) for details.`,
      '## Roadmap',
      'TODO',
      '## Empty',
    ].join('\n'),
  },
  {
    path: 'docs/guide.md',
    updated: '2020-05-05',
    text: [
      `${'Padding before the fact, well past two hundred characters in total. '.repeat(4)}Use Node 20 with \`pnpm install\`.`,
      '',
      'Run `npm ci` in automation and `pnpm run test:unit` before a push.',
      'Open http://localhost:8080 and branch off `develop`.',
      'Released under the Apache 2.0 licence. See [missing](missing.md).',
    ].join('\n'),
  },
  { path: 'docs/old.md', text: '# Old\n\nLast updated: 2021-02-03\n\nComing soon.\n' },
  { path: 'package.json', text: '{\n  "version": "1.0.0",\n  "engines": {\n    "node": ">=22"\n  }\n}\n' },
];

test('findings are ordered contradictions first, then severity, then id, and runs are equal', () => {
  const report = findWeakSpots(MESSY, { now: NOW });
  assert.deepEqual(ids(report), [
    'contradiction.default-branch',
    'contradiction.default-port',
    'contradiction.install-command',
    'contradiction.licence',
    'contradiction.node-version',
    'contradiction.package-manager',
    'contradiction.test-command',
    'missing.agent-instructions',
    'missing.architecture',
    'missing.broken-link.docs-guide-md',
    'missing.broken-link.readme-md',
    'missing.conventions',
    'missing.decisions',
    'missing.run',
    'missing.setup',
    'missing.testing',
    'stale.manifest.node-version',
    'stale.manifest.version',
    'stale.old-date.docs-guide-md',
    'stale.old-date.docs-old-md',
    'stale.placeholder.docs-old-md',
    'stale.placeholder.readme-md',
  ]);
  assert.deepEqual(report.summary, {
    documents: 4,
    missing: 9,
    stale: 6,
    contradictions: 7,
    verdict: 'Fix 7 contradictions before planning.',
  });
  assert.deepEqual(findWeakSpots(MESSY, { now: NOW }), report);
  assert.deepEqual(findWeakSpots([...MESSY].reverse(), { now: NOW }), report);
});

test('severity and who_can_fix follow the kind of check', () => {
  const report = findWeakSpots(MESSY, { now: NOW });
  const expected = [
    ['contradiction.', 'high', 'person'],
    ['missing.broken-link.', 'medium', 'agent'],
    ['missing.', 'medium', 'person'],
    ['stale.manifest.', 'medium', 'agent'],
    ['stale.old-date.', 'low', 'person'],
    ['stale.placeholder.', 'low', 'person'],
  ];
  for (const found of report.findings) {
    const [, severity, who] = expected.find(([prefix]) => found.id.startsWith(prefix));
    assert.equal(found.severity, severity, found.id);
    assert.equal(found.who_can_fix, who, found.id);
    assert.equal(found.kind, found.id.split('.')[0], found.id);
  }
  assert.equal(byId(report, 'contradiction.node-version').evidence.length, 2);
});

test('every quote is short and verbatim on the cited line, and findings have only the agreed keys', () => {
  const report = findWeakSpots(MESSY, { now: NOW });
  const linesOf = (path) => MESSY.find((doc) => doc.path === path).text.split(/\r?\n/);
  for (const found of report.findings) {
    assert.deepEqual(Object.keys(found), ['id', 'kind', 'severity', 'title', 'evidence', 'fix', 'who_can_fix']);
    assert.ok(!/[!]/.test(found.title + found.fix), found.id);
    if (/^missing\.(?!broken-link)/.test(found.id)) {
      assert.deepEqual(found.evidence, []);
      continue;
    }
    assert.ok(found.evidence.length >= 1, `${found.id} has no evidence`);
    for (const item of found.evidence) {
      assert.deepEqual(Object.keys(item), ['path', 'line', 'quote']);
      assert.ok(item.quote.length > 0 && item.quote.length <= 120, `${found.id}: quote length ${item.quote.length}`);
      assert.ok(linesOf(item.path)[item.line - 1].includes(item.quote), `${found.id}: ${item.quote}`);
    }
  }

  // On the long lines the quote is a window that still holds the match.
  const link = byId(report, 'missing.broken-link.readme-md').evidence[0];
  assert.equal(link.line, 8);
  assert.equal(link.quote.length <= 120 && link.quote.includes('[the plan](docs/plan.md)'), true);
  const node = byId(report, 'contradiction.node-version').evidence.find((e) => e.path === 'docs/guide.md');
  assert.equal(node.line, 1);
  assert.ok(node.quote.includes('Node 20'), node.quote);
  const manifest = byId(report, 'stale.manifest.node-version').evidence.at(-1);
  assert.deepEqual(manifest, { path: 'package.json', line: 4, quote: '"node": ">=22"' });
});
