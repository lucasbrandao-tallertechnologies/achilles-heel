import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findWeakSpots } from '../src/core/index.js';

// The fact line sits on line 3 of a.md and on line 2 of b.md.
const pair = (lineA, lineB) => [
  { path: 'a.md', text: `# A\n\n${lineA}\n` },
  { path: 'b.md', text: `# B\n${lineB}\n` },
];

const contradictionsIn = (documents) =>
  findWeakSpots(documents).findings.filter((f) => f.kind === 'contradiction');

const FACTS = [
  {
    fact: 'node-version',
    title: 'Two Node versions are documented',
    disagree: ['Requires Node 18', 'Use Node.js v20.1 or newer'],
    agree: ['Requires Node 18', 'Needs node >= 18 and Node version 18'],
  },
  {
    fact: 'package-manager',
    title: 'Two package managers are documented',
    disagree: ['Build with `npm run build`', 'Build with `pnpm run build`'],
    agree: ['Build with `npm run build`', 'Start with `npm start`'],
  },
  {
    fact: 'install-command',
    title: 'Two install commands are documented',
    disagree: ['Run `npm install`', 'Run `npm ci`'],
    agree: ['Run `npm install`', 'Run `npm i --no-audit`'],
  },
  {
    fact: 'test-command',
    title: 'Two test commands are documented',
    disagree: ['Run `npm test`', 'Run `npm run test:unit`'],
    agree: ['Run `npm test`', 'Run `npm run test`'],
  },
  {
    fact: 'default-port',
    title: 'Two default ports are documented',
    disagree: ['The server listens on port 3000', 'Open http://localhost:8080 in a browser'],
    agree: ['Set PORT=3000', 'Open http://127.0.0.1:3000 or use port: 3000'],
  },
  {
    fact: 'default-branch',
    title: 'Two default branches are documented',
    disagree: ['The default branch is `main`', 'Branch off `develop` for new work'],
    agree: ['Default branch: main', 'Always branch from main'],
  },
  {
    fact: 'licence',
    title: 'Two licences are documented',
    disagree: ['License: MIT', 'This project is licensed under the Apache 2.0 license'],
    agree: ['Licence: MIT', 'Released under the MIT licence'],
  },
];

for (const { fact, title, disagree, agree } of FACTS) {
  test(`${fact}: two documents that disagree give one contradiction`, () => {
    const found = contradictionsIn(pair(...disagree));
    assert.deepEqual(found, [
      {
        id: `contradiction.${fact}`,
        kind: 'contradiction',
        severity: 'high',
        title,
        evidence: [
          { path: 'a.md', line: 3, quote: disagree[0] },
          { path: 'b.md', line: 2, quote: disagree[1] },
        ],
        fix: found[0]?.fix,
        who_can_fix: 'person',
      },
    ]);
    assert.match(found[0].fix, /^Decide the .+\.$/);
  });

  test(`${fact}: two documents that agree give no contradiction`, () => {
    assert.deepEqual(contradictionsIn(pair(...agree)), []);
  });
}

test('the same install command under two managers is one package-manager contradiction', () => {
  const ids = contradictionsIn(pair('Run `npm install`', 'Run `pnpm install`')).map((f) => f.id);
  assert.deepEqual(ids, ['contradiction.package-manager']);
});

test('a global install of another manager is not a contradiction', () => {
  const documents = [
    { path: 'README.md', text: '# Setup\n\n```\nnpm install -g pnpm\npnpm install\npnpm test\n```\n' },
    { path: 'CONTRIBUTING.md', text: '# Contributing\n\nnpm i --global pnpm, then `pnpm run build`.\n' },
  ];
  assert.deepEqual(contradictionsIn(documents), []);
});

test('installing a named package is not an install command', () => {
  assert.deepEqual(contradictionsIn(pair('Run `npm ci`', 'Add it with `npm install left-pad`')), []);
});

test('node_modules is not a Node version', () => {
  assert.deepEqual(contradictionsIn(pair('Requires Node 18', 'Delete node_modules 20 times if needed')), []);
});

test('more than two values are counted with a digit, first occurrence of each', () => {
  const documents = [
    { path: 'a.md', text: 'Node 18\nNode 20\nNode 18\n' },
    { path: 'b.md', text: 'Node 22\nNode 20\n' },
  ];
  const [found, ...rest] = contradictionsIn(documents);
  assert.deepEqual(rest, []);
  assert.equal(found.title, '3 Node versions are documented');
  assert.deepEqual(found.evidence, [
    { path: 'a.md', line: 1, quote: 'Node 18' },
    { path: 'a.md', line: 2, quote: 'Node 20' },
    { path: 'b.md', line: 1, quote: 'Node 22' },
  ]);
});

test('prose that only looks like a fact is not read as one', () => {
  const docs = pair('Create a branch from your fork', 'The default branch is `main`');
  docs.push({ path: 'c.md', text: 'Licence: see the licence file\n\nReleased under the terms of the MIT licence\n' });
  docs.push({ path: 'd.md', text: 'Run `npm test`, which calls `node --test`\n' });
  assert.deepEqual(contradictionsIn(docs), []);
});
