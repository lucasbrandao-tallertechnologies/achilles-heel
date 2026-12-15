import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CORE = fileURLToPath(new URL('../src/core', import.meta.url));

// from '...', import '...', import('...') and require('...') of a banned module.
const BANNED_IMPORT =
  /(?:from|import|require)\s*\(?\s*['"`](?:node:)?(?:fs|net|http|https|child_process)(?:\/[^'"`]*)?['"`]/;

async function filesUnder(dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await filesUnder(path)));
    else found.push(path);
  }
  return found;
}

test('the purity pattern catches every import form', () => {
  for (const line of [
    "import fs from 'fs';",
    "import { readFile } from 'node:fs/promises';",
    "import 'node:net';",
    'const http = await import("http");',
    "const https = require('node:https');",
    "import { exec } from 'child_process';",
  ]) {
    assert.match(line, BANNED_IMPORT);
  }
  assert.doesNotMatch("import { posix } from 'node:path';", BANNED_IMPORT);
});

test('src/core does no I/O and reads no clock or environment', async () => {
  const files = await filesUnder(CORE);
  assert.ok(files.length > 0);
  for (const file of files) {
    const source = await readFile(file, 'utf8');
    assert.doesNotMatch(source, BANNED_IMPORT, file);
    assert.ok(!source.includes('process.env'), `${file} reads process.env`);
    assert.ok(!source.includes('Date.now('), `${file} reads the clock`);
    assert.doesNotMatch(source, /new Date\(\s*\)/, file);
  }
});
