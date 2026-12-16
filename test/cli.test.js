import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { findWeakSpots, suggestAgents } from '../src/core/index.js';
import { loadDocuments } from '../src/load.js';
import { main } from '../src/cli.js';

const SAMPLE = fileURLToPath(new URL('../examples/olive-grove', import.meta.url));
const CLEAN = fileURLToPath(new URL('./fixtures/clean', import.meta.url));
const BIN = fileURLToPath(new URL('../bin/achilles-heel.js', import.meta.url));
const exec = promisify(execFile);

// Runs the command line in this process, with a fixed date and a fake terminal.
async function run(argv, { env = {}, isTTY = false, now = new Date('2026-12-16T10:00:00Z') } = {}) {
  const out = [];
  const err = [];
  const code = await main(argv, {
    stdout: { isTTY, write: (text) => out.push(text) },
    stderr: { write: (text) => err.push(text) },
    env,
    now: () => now,
  });
  return { code, out: out.join(''), err: err.join('') };
}

const SEVEN = [
  'contradiction.node-version',
  'contradiction.package-manager',
  'missing.agent-instructions',
  'missing.broken-link.readme-md',
  'missing.testing',
  'stale.old-date.docs-architecture-md',
  'stale.placeholder.docs-operations-md',
];

test('demo prints the seven findings, the verdict and where the tool looked', async () => {
  const { code, out, err } = await run(['demo']);
  assert.equal(code, 0);
  assert.equal(err, '');
  for (const id of SEVEN) assert.ok(out.includes(id), `lacks ${id}`);
  assert.ok(out.includes('Fix 2 contradictions before planning.'));
  assert.ok(out.includes('looked for files named testing, tests; headings "test", "tests", "testing"'));
  assert.ok(out.includes('looked for files named agents, claude, gemini, copilot-instructions'));
  assert.ok(out.includes('Suggested agents'));
});

test('the date is passed on: the stale finding is there for demo, scan and --json', async () => {
  const stale = 'stale.old-date.docs-architecture-md';
  assert.ok((await run(['demo'])).out.includes(stale));
  assert.ok((await run(['scan', SAMPLE])).out.includes(stale));
  assert.ok(JSON.parse((await run(['demo', '--json'])).out).findings.some((f) => f.id === stale));
});

test('the stale check follows the date the command line is given', async () => {
  const stale = 'stale.old-date.docs-architecture-md';
  const early = await run(['demo'], { now: new Date('2024-06-01T00:00:00Z') });
  assert.ok(!early.out.includes(stale), 'the document is 82 days old then');
  const late = await run(['demo'], { now: new Date('2026-12-16T00:00:00Z') });
  assert.match(late.out, /2024-03-11, 1010 days ago/);
});

test('demo --json is the report and the suggestions of the library', async () => {
  const { code, out } = await run(['demo', '--json']);
  assert.equal(code, 0);
  const documents = await loadDocuments(SAMPLE);
  const options = { project: 'olive-grove', now: new Date('2026-12-16T10:00:00Z') };
  const { project: _, ...agents } = suggestAgents(documents, options);
  assert.deepEqual(JSON.parse(out), { ...findWeakSpots(documents, options), ...agents });
  assert.deepEqual(Object.keys(JSON.parse(out)), ['project', 'summary', 'findings', 'detected', 'agents', 'notes']);
  assert.equal(JSON.parse(out).project, 'olive-grove');
});

test('--strict exits 1 only when a finding has high severity', async () => {
  assert.equal((await run(['demo', '--strict'])).code, 1);
  assert.equal((await run(['demo'])).code, 0);
  assert.equal((await run(['scan', CLEAN, '--strict'])).code, 0);
  assert.equal((await run(['--strict', 'demo', '--json'])).code, 1);
});

test('scan names the project after the folder, resolved', async () => {
  const { out } = await run(['scan', join(SAMPLE, 'docs', '..'), '--json']);
  assert.equal(JSON.parse(out).project, 'olive-grove');
  assert.equal(JSON.parse((await run(['scan', CLEAN, '--json'])).out).project, 'clean');
});

test('scan ignores node_modules, .git and dist', async () => {
  const root = await mkdtemp(join(tmpdir(), 'achilles-heel-scan-'));
  try {
    const files = ['README.md', 'docs/setup.md', 'node_modules/pkg/README.md', '.git/notes.md', 'dist/guide.md'];
    for (const file of files) {
      await mkdir(dirname(join(root, file)), { recursive: true });
      await writeFile(join(root, file), '# Title\n\nText.\n');
    }
    const { code, out } = await run(['scan', root, '--json']);
    assert.equal(code, 0);
    assert.equal(JSON.parse(out).summary.documents, 2);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('colour only on a terminal with NO_COLOR unset', async () => {
  const esc = /\u001b\[/;
  assert.match((await run(['demo'], { isTTY: true })).out, esc);
  assert.doesNotMatch((await run(['demo'], { isTTY: true, env: { NO_COLOR: '1' } })).out, esc);
  assert.doesNotMatch((await run(['demo'], { isTTY: false })).out, esc);
  assert.doesNotMatch((await run(['demo', '--json'], { isTTY: true })).out, esc);
});

test('usage errors print the usage to stderr and exit 2', async () => {
  const missing = await run(['scan', join(tmpdir(), 'achilles-heel-no-such-folder')]);
  const unknown = await run(['frobnicate']);
  for (const result of [missing, unknown, await run([]), await run(['scan']), await run(['demo', '--nope'])]) {
    assert.equal(result.code, 2);
    assert.equal(result.out, '');
    assert.match(result.err, /Usage: achilles-heel/);
  }
  assert.match(missing.err, /Cannot read/);
  assert.match(unknown.err, /Unknown command: frobnicate/);
});

test('--help prints the usage and names the flags and the server', async () => {
  for (const flag of ['--help', '-h']) {
    const { code, out, err } = await run([flag]);
    assert.equal(code, 0);
    assert.equal(err, '');
    for (const word of ['demo', 'scan <folder>', '--json', '--strict', 'MCP server']) assert.ok(out.includes(word));
  }
});

test('the executable runs end to end with piped output and today as the date', async () => {
  const { stdout } = await exec(process.execPath, [BIN, 'demo'], { env: { ...process.env, NO_COLOR: '' } }).catch((e) => e);
  assert.doesNotMatch(stdout, /\u001b\[/);
  assert.ok(stdout.includes('stale.old-date.docs-architecture-md'));
  const strict = await exec(process.execPath, [BIN, 'demo', '--strict']).catch((e) => e);
  assert.equal(strict.code, 1);
  const bad = await exec(process.execPath, [BIN, 'nope']).catch((e) => e);
  assert.equal(bad.code, 2);
  assert.match(bad.stderr, /Usage: achilles-heel/);
});
