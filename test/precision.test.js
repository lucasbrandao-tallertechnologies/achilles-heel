import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findWeakSpots, suggestAgents } from '../src/core/index.js';

const ids = (report) => report.findings.map((f) => f.id);
const withPrefix = (report, prefix) => report.findings.filter((f) => f.id.startsWith(prefix));
const contradictionIds = (documents) => ids(findWeakSpots(documents)).filter((id) => id.startsWith('contradiction.'));
const manifest = (node) => ({
  path: 'package.json',
  text: `{\n  "name": "sample",\n  "version": "1.0.0",\n  "engines": { "node": "${node}" }\n}\n`,
});
const manifestFindings = (docText, node) =>
  withPrefix(findWeakSpots([{ path: 'README.md', text: `# Sample\n\n${docText}\n` }, manifest(node)]), 'stale.manifest.node');

// Case 1: placeholder words inside inline code

test('case 1: placeholder words in inline code are not placeholders, a bare one still is', () => {
  const table = '| stale | Placeholders left in | `TODO`, `TBD`, `FIXME` |';
  const clean = findWeakSpots([{ path: 'a.md', text: `# Guide\n\n${table}\n` }]);
  assert.deepEqual(withPrefix(clean, 'stale.placeholder'), []);

  const mixed = findWeakSpots([{ path: 'a.md', text: `# Guide\n\n${table}\n\nTODO write this\n` }]);
  const [found] = withPrefix(mixed, 'stale.placeholder');
  assert.deepEqual(found.evidence, [{ path: 'a.md', line: 5, quote: 'TODO write this' }]);
});

// Case 2: data blocks are not facts

const nodeConflict = (fence, line) => [
  { path: 'a.md', text: `# A\n\nRequires Node 18\n` },
  { path: 'b.md', text: `# B\n\n\`\`\`${fence}\n${line}\n\`\`\`\n` },
];

test('case 2: data blocks are skipped for facts, shell blocks are not', () => {
  for (const tag of ['json', 'jsonc', 'yaml', 'yml', 'toml', 'xml', 'csv', 'JSON']) {
    assert.deepEqual(contradictionIds(nodeConflict(tag, 'Use Node 20 or newer')), [], tag);
  }
  assert.deepEqual(contradictionIds(nodeConflict('sh', '# Use Node 20 or newer')), ['contradiction.node-version']);
  assert.deepEqual(contradictionIds(nodeConflict('', 'Use Node 20 or newer')), ['contradiction.node-version']);
});

// Case 3: a language named only to say it is not used

const detected = (text, more = []) => suggestAgents([{ path: 'README.md', text: `# App\n\n${text}\n` }, ...more]).detected;

test('case 3: negated names are not detected', () => {
  assert.deepEqual(detected('No TypeScript, no bundler.').languages, []);
  assert.deepEqual(detected('We build it without React.').frameworks, []);
  assert.deepEqual(detected('We use plain handlers instead of Express.').frameworks, []);
  assert.deepEqual(detected('This is not a TypeScript project.').languages, []);
  assert.deepEqual(detected('Built with no Python at all? No. Without the Python runtime.').languages, []);
});

test('case 3: a name that is also stated without negation is still detected', () => {
  const other = { path: 'docs/stack.md', text: '# Stack\n\nWritten in TypeScript.\n' };
  assert.deepEqual(detected('No TypeScript in the browser code.', [other]).languages, ['TypeScript']);
  assert.deepEqual(detected('No TypeScript here. TypeScript is used by the tooling.').languages, ['TypeScript']);
  assert.deepEqual(detected('The page is built with React, not Vue.').frameworks, ['React']);
});

// Case 4: ids of two paths that differ only in punctuation

const todo = (path) => ({ path, text: '# Notes\n\nTODO\n' });

test('case 4: colliding path slugs get different, stable ids', () => {
  const run = (documents) => ids(findWeakSpots(documents)).filter((id) => id.startsWith('stale.placeholder.'));
  const forward = run([todo('a_b.md'), todo('a-b.md')]);
  assert.equal(forward.length, 2);
  assert.notEqual(forward[0], forward[1]);
  for (const id of forward) assert.match(id, /^stale\.placeholder\.a-b-md-[a-z0-9]+$/);
  assert.deepEqual(run([todo('a-b.md'), todo('a_b.md')]), forward);
  assert.deepEqual(run([todo('a_b.md'), todo('a-b.md')]), forward);
});

test('case 4: a path without a collision keeps its current id', () => {
  const report = findWeakSpots([todo('a_b.md'), todo('a-b.md'), todo('docs/guide.md')]);
  assert.ok(ids(report).includes('stale.placeholder.docs-guide-md'));
  assert.deepEqual(ids(findWeakSpots([todo('a_b.md')])), ids(findWeakSpots([todo('a_b.md')])));
  assert.ok(ids(findWeakSpots([todo('a_b.md')])).includes('stale.placeholder.a-b-md'));
});

// Case 5: engines is a range, not a major number

test('case 5: ">=18" allows "Node 20 or newer", ">=20" does not allow "Requires Node 18"', () => {
  assert.deepEqual(manifestFindings('Node 20 or newer.', '>=18'), []);
  assert.equal(manifestFindings('Requires Node 18.', '>=20').length, 1);
});

test('case 5: caret, alternatives, x-ranges, tilde, hyphen and greater-than ranges', () => {
  const cases = [
    ['^20', 'Requires Node 20.', 0],
    ['^20', 'Requires Node 18.', 1],
    ['^20.3.1', 'Node 22', 1],
    ['18 || 20', 'Requires Node 20.', 0],
    ['18 || 20', 'Requires Node 18.', 0],
    ['18 || 20', 'Requires Node 22.', 1],
    ['18.x', 'Requires Node 18.', 0],
    ['18.x', 'Requires Node 20.', 1],
    ['~18.12', 'Requires Node 18.', 0],
    ['~18.12', 'Requires Node 20.', 1],
    ['18 - 20', 'Requires Node 20.', 0],
    ['18 - 20', 'Requires Node 22.', 1],
    ['>18', 'Requires Node 20.', 0],
    ['>18', 'Requires Node 18.', 1],
    ['>=18.12', 'Requires Node 18.', 0],
    ['v20', 'Requires Node 20.', 0],
  ];
  for (const [range, text, count] of cases) {
    assert.equal(manifestFindings(text, range).length, count, `${range} against "${text}"`);
  }
});

test('case 5: a range in a form that is not supported gives no finding', () => {
  assert.deepEqual(manifestFindings('Requires Node 18.', 'lts/*'), []);
});

// Case 6: only the service's own port is the default port

test('case 6: another service port is not the default port', () => {
  const service = { path: 'README.md', text: '# S\n\nThe service listens on port 4100.\n' };
  const database = { path: 'docs/db.md', text: '# D\n\nPostgreSQL runs on port 5432.\n' };
  assert.deepEqual(contradictionIds([service, database]), []);
  const cache = { path: 'docs/cache.md', text: '# C\n\nThe Redis cache listens on port 6379.\n' };
  assert.deepEqual(contradictionIds([service, cache]), []);
});

test('case 6: two ports for the service itself still contradict', () => {
  const a = { path: 'README.md', text: '# S\n\nThe default port is 4100.\n' };
  const b = { path: 'docs/run.md', text: '# R\n\nThe service listens on port 8080.\n' };
  assert.deepEqual(contradictionIds([a, b]), ['contradiction.default-port']);
  const c = { path: 'docs/dev.md', text: '# R\n\nOpen http://localhost:3000 and set PORT=3000.\n' };
  assert.deepEqual(contradictionIds([c, { path: 'x.md', text: '# X\n\nruns on port 3000\n' }]), []);
});

// Case 7: links with escapes and links inside code

const guide = { path: 'docs/deploy guide.md', text: '# Deploy\n\nSteps.\n' };

test('case 7: %20 in a link target resolves to the file with a space', () => {
  const readme = { path: 'README.md', text: '# R\n\nSee [Deploy](docs/deploy%20guide.md).\n' };
  assert.deepEqual(withPrefix(findWeakSpots([readme, guide]), 'missing.broken-link'), []);
  const missing = { path: 'README.md', text: '# R\n\nSee [Deploy](docs/deploy%20other.md).\n' };
  assert.equal(withPrefix(findWeakSpots([missing, guide]), 'missing.broken-link').length, 1);
  const malformed = { path: 'README.md', text: '# R\n\nSee [Deploy](docs/100%.md).\n' };
  assert.equal(withPrefix(findWeakSpots([malformed, guide]), 'missing.broken-link').length, 1);
});

test('case 7: link syntax inside inline code is not checked, a real broken link beside it is', () => {
  const inCode = { path: 'README.md', text: '# R\n\nWrite links as `[x](missing.md)`.\n' };
  assert.deepEqual(withPrefix(findWeakSpots([inCode]), 'missing.broken-link'), []);

  const both = { path: 'README.md', text: '# R\n\nWrite `[x](missing.md)` and see [gone](gone.md).\n' };
  const [found] = withPrefix(findWeakSpots([both]), 'missing.broken-link');
  assert.deepEqual(found.evidence, [
    { path: 'README.md', line: 3, quote: 'Write `[x](missing.md)` and see [gone](gone.md).' },
  ]);
});

// Case 8: one licence, several spellings

const licences = (a, b) =>
  contradictionIds([
    { path: 'README.md', text: `# R\n\n${a}\n` },
    { path: 'docs/legal.md', text: `# L\n\n${b}\n` },
  ]);

test('case 8: spellings of one licence do not contradict', () => {
  assert.deepEqual(licences('Licensed under the Apache License 2.0', 'Licence: Apache-2.0'), []);
  assert.deepEqual(licences('Licence: Apache 2', 'Released under the Apache 2.0 licence'), []);
  assert.deepEqual(licences('Licence: GPLv3', 'Licensed under the GNU GPL v3'), []);
  assert.deepEqual(licences('Licence: BSD 3-Clause', 'Licence: BSD-3-Clause'), []);
  assert.deepEqual(licences('Licence: MIT', 'Released under the MIT licence'), []);
});

test('case 8: different licences still contradict', () => {
  assert.deepEqual(licences('Licence: MIT', 'Licence: Apache-2.0'), ['contradiction.licence']);
  assert.deepEqual(licences('Licence: GPLv2', 'Licence: GPLv3'), ['contradiction.licence']);
  assert.deepEqual(licences('Licence: BSD 2-Clause', 'Licence: BSD 3-Clause'), ['contradiction.licence']);
  assert.deepEqual(licences('Licence: LGPL-2.1', 'Licence: GPL-3.0'), ['contradiction.licence']);
});

// Follow-up: the official wordings of the licences, with a comma

test('case 8: the official wording with a comma is the same licence', () => {
  assert.deepEqual(licences('Licensed under the Apache License, Version 2.0', 'License: Apache-2.0'), []);
  assert.deepEqual(licences('Licensed under the Apache License, Version 2.0.', 'Licence: Apache 2.0'), []);
  assert.deepEqual(licences('Licensed under the Mozilla Public License, Version 2.0', 'Licence: MPL-2.0'), []);
  assert.deepEqual(licences('Licensed under the Mozilla Public License 2.0', 'Licence: MPL 2.0'), []);
  assert.deepEqual(licences('Licensed under the GNU General Public License, version 3', 'Licence: GPL-3.0'), []);
  assert.deepEqual(licences('Licensed under the GNU General Public License v2', 'Licence: GPL-2.0'), []);
  assert.deepEqual(licences('Licensed under the GNU Lesser General Public License, version 2.1', 'Licence: LGPL-2.1'), []);
  assert.deepEqual(licences('Licensed under the GNU Affero General Public License, version 3', 'Licence: AGPL-3.0'), []);
});

test('case 8: the official wordings of different licences still contradict', () => {
  const apache = 'Licensed under the Apache License, Version 2.0';
  assert.deepEqual(licences(apache, 'Licence: MIT'), ['contradiction.licence']);
  assert.deepEqual(licences(apache, 'Licensed under the Mozilla Public License, Version 2.0'), ['contradiction.licence']);
  const gpl = 'Licensed under the GNU General Public License, version 3';
  assert.deepEqual(licences(gpl, 'Licensed under the GNU Affero General Public License, version 3'), ['contradiction.licence']);
  assert.deepEqual(licences(gpl, 'Licensed under the GNU General Public License, version 2'), ['contradiction.licence']);
  assert.deepEqual(licences(gpl, 'Licensed under the GNU Lesser General Public License, version 3'), ['contradiction.licence']);
});

// Follow-up: comparators joined by a space, "<" and "<=", a space after the operator

test('case 5: space-joined comparators must all hold', () => {
  const cases = [
    ['>=18 <23', 'Requires Node 20.', 0],
    ['>=18 <23', 'Requires Node 18.', 0],
    ['>=18 <23', 'Requires Node 22.', 0],
    ['>=18 <23', 'Requires Node 16.', 1],
    ['>=18 <23', 'Requires Node 24.', 1],
    ['>=18 <=22', 'Requires Node 22.', 0],
    ['>=18 <=22', 'Requires Node 23.', 1],
    ['>=18.12 <22.1', 'Requires Node 22.', 0],
    ['>=16 <18 || >=20', 'Requires Node 17.', 0],
    ['>=16 <18 || >=20', 'Requires Node 19.', 1],
    ['>=16 <18 || >=20', 'Requires Node 21.', 0],
  ];
  for (const [range, text, count] of cases) {
    assert.equal(manifestFindings(text, range).length, count, `${range} against "${text}"`);
  }
});

test('case 5: a lone "<" or "<=" range', () => {
  const cases = [
    ['<22', 'Requires Node 20.', 0],
    ['<22', 'Requires Node 22.', 1],
    ['<=22', 'Requires Node 22.', 0],
    ['<=22', 'Requires Node 23.', 1],
  ];
  for (const [range, text, count] of cases) {
    assert.equal(manifestFindings(text, range).length, count, `${range} against "${text}"`);
  }
});

test('case 5: a space after the operator is read like none', () => {
  const cases = [
    ['>= 18', 'Requires Node 20.', 0],
    ['>= 20', 'Requires Node 18.', 1],
    ['>= 18 < 23', 'Requires Node 24.', 1],
    ['>= 18 < 23', 'Requires Node 20.', 0],
    ['^ 20', 'Requires Node 20.', 0],
    ['<= 22', 'Requires Node 23.', 1],
  ];
  for (const [range, text, count] of cases) {
    assert.equal(manifestFindings(text, range).length, count, `${range} against "${text}"`);
  }
});

test('case 5: a hyphen range and an unsupported part are still read as before', () => {
  assert.equal(manifestFindings('Requires Node 22.', '18 - 20').length, 1);
  assert.deepEqual(manifestFindings('Requires Node 18.', '>=18 lts/*'), []);
});

// Review fixes

// A synchronous regex cannot be stopped by the test runner's own timeout, so a slow run is done in a child process.
const SUGGEST = fileURLToPath(new URL('../src/core/index.js', import.meta.url));
function detectedInChild(text) {
  const code = `
    import { suggestAgents } from ${JSON.stringify(pathToFileURL(SUGGEST).href)};
    const start = performance.now();
    const { detected } = suggestAgents([{ path: 'a.md', text: ${JSON.stringify(text)} }]);
    console.log(JSON.stringify({ languages: detected.languages, ms: performance.now() - start }));
  `;
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 10000 });
  assert.equal(run.status, 0, `the check did not finish in time: ${run.error ?? run.stderr}`);
  return JSON.parse(run.stdout);
}

test('negation: long runs of separators do not slow the check down', () => {
  const runs = {
    dashes: '-'.repeat(5000),
    spaces: ' '.repeat(5000),
    punctuation: '.,;:!?'.repeat(1000),
    articles: 'the a an '.repeat(1000),
    mixed: '- the .'.repeat(1000),
  };
  for (const [name, run] of Object.entries(runs)) {
    const { languages, ms } = detectedInChild(`# A\n\nIs it slow? No.\n\n${run}\n\nWe use TypeScript.\n`);
    assert.deepEqual(languages, ['TypeScript'], name);
    assert.ok(ms < 2000, `${name}: took ${ms} ms`);
  }
});

test('negation: a negation word followed by a long run of separators still negates', () => {
  const { languages } = detectedInChild(`# A\n\nNo ${'- '.repeat(500)}TypeScript here.\n`);
  assert.deepEqual(languages, []);
});

test('case 6: "runs on" needs the word port to be a port', () => {
  const service = { path: 'README.md', text: '# S\n\nThe service listens on port 4100.\n' };
  for (const sentence of ['The job runs on 16 nodes.', 'It runs on 64-bit machines.', 'It is running on 3 hosts.']) {
    assert.deepEqual(contradictionIds([service, { path: 'docs/a.md', text: `# A\n\n${sentence}\n` }]), [], sentence);
  }
  const other = { path: 'docs/a.md', text: '# A\n\nThe service runs on port 8080.\n' };
  assert.deepEqual(contradictionIds([service, other]), ['contradiction.default-port']);
});

test('case 6: a web server or proxy port is not the default port', () => {
  const service = { path: 'README.md', text: '# S\n\nThe service listens on port 4100.\n' };
  for (const sentence of [
    'Nginx runs on port 8080.',
    'Caddy listens on port 8081.',
    'The Traefik proxy listens on port 8082.',
    'HAProxy runs on port 8083.',
    'The load balancer listens on port 8084.',
    'Apache runs on port 8085.',
  ]) {
    assert.deepEqual(contradictionIds([service, { path: 'docs/a.md', text: `# A\n\n${sentence}\n` }]), [], sentence);
  }
});

test('case 8: the Apache wording with a comma, in the forms it is usually written', () => {
  for (const wording of [
    'Licensed under the Apache License, Version 2.0',
    'Licensed under the Apache License, Version 2.0.',
    'Licensed under the Apache License, Version 2.0 (the "License");',
    'Licensed under the Apache License, version 2.0 or later',
  ]) {
    assert.deepEqual(licences(wording, 'License: Apache-2.0'), [], wording);
    assert.deepEqual(licences('License: Apache-2.0', wording), [], wording);
  }
});
