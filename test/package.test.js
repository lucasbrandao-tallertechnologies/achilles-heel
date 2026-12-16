import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const path = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url));
const manifest = JSON.parse(await readFile(path('package.json'), 'utf8'));

test('npm can install and run it straight from GitHub', async () => {
  assert.equal(manifest.bin['achilles-heel'], 'bin/achilles-heel.js');
  const bin = await readFile(path(manifest.bin['achilles-heel']), 'utf8');
  assert.ok(bin.startsWith('#!/usr/bin/env node\n'));
  assert.ok(((await stat(path('bin/achilles-heel.js'))).mode & 0o111) !== 0, 'the bin is executable');
  for (const script of ['prepare', 'prepack', 'preinstall', 'install', 'postinstall', 'build']) {
    assert.equal(manifest.scripts?.[script], undefined, `${script} would run on install`);
  }
});

test('the package ships what demo needs', () => {
  for (const entry of ['bin', 'src', 'examples/olive-grove']) assert.ok(manifest.files.includes(entry), entry);
});

test('the only dependencies are the MCP SDK and the zod it requires', () => {
  assert.deepEqual(Object.keys(manifest.dependencies).sort(), ['@modelcontextprotocol/sdk', 'zod']);
});
