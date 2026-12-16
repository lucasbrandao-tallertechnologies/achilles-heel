import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = join(ROOT, 'bin', 'achilles-heel.js');
const exec = promisify(execFile);
const read = (file) => readFile(join(ROOT, file), 'utf8');

// The age changes every day, so it is ignored on both sides.
const withoutAge = (text) => text.replace(/\d+ days? ago/g, 'N days ago').trim();

test('the demo output in the README is what the demo command prints now', async () => {
  const readme = await read('README.md');
  const [, shown] = readme.match(/<details>\n<summary>[^\n]*<\/summary>\n\n```text\n([\s\S]*?)\n```\n\n<\/details>/);
  const { stdout } = await exec(process.execPath, [BIN, 'demo'], { env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(withoutAge(shown), withoutAge(stdout));
});

test('the README has the required shape and nothing from the interim version', async () => {
  const readme = await read('README.md');
  assert.equal((readme.match(/^<h1>$/gm) ?? []).length, 1);
  assert.deepEqual([...readme.matchAll(/^## (.+)$/gm)].map((m) => m[1]), [
    'Try it',
    'What it finds',
    'Add it to Chiron',
    'Run it on your own folder',
    'The two tools',
    'How it works',
    'Built with Chiron',
    'Licence',
  ]);
  assert.equal((readme.match(/If you are an agent/g) ?? []).length, 1);
  assert.ok(readme.includes('`-y github:lucasbrandao-tallertechnologies/achilles-heel`'));
  assert.doesNotMatch(readme, /·|\p{Extended_Pictographic}|align=|width=/u);
  assert.doesNotMatch(readme.replace(/!\[/g, '['), /!/);
  for (const id of [
    'contradiction.node-version',
    'contradiction.package-manager',
    'missing.agent-instructions',
    'missing.broken-link.readme-md',
    'missing.testing',
    'stale.old-date.docs-architecture-md',
    'stale.placeholder.docs-operations-md',
    'Fix 2 contradictions before planning.',
  ]) {
    assert.ok(readme.includes(id), `README lacks ${id}`);
  }
});

test('every image and AGENTS.md link in the README resolves in the repository', async () => {
  const readme = (await read('README.md')).replace(/```[\s\S]*?```/g, ''); // links quoted in the demo output are not links
  const targets = [...readme.matchAll(/(?:srcset|src)="([^"]+)"|\]\(([^)\s]+)\)/g)].map((m) => m[1] ?? m[2]);
  const local = targets.filter((target) => !/^(?:https?:|#)/.test(target));
  assert.ok(local.includes('AGENTS.md'));
  assert.ok(local.filter((target) => target.endsWith('.png')).length >= 3);
  for (const target of local) assert.ok(existsSync(join(ROOT, target)), `${target} is missing`);
});

test('the README images are the ones that were supplied', async () => {
  const spec = join(ROOT, '..', 'spec');
  if (!existsSync(spec)) return; // only present next to the checkout the work order came with
  for (const name of ['readme-banner-light.png', 'readme-banner-dark.png', 'readme-report.png']) {
    assert.deepEqual(await readFile(join(ROOT, 'docs', 'assets', name)), await readFile(join(spec, name)), name);
  }
});

test('AGENTS.md names both tools and every input field the server declares', async () => {
  const agents = await read('AGENTS.md');
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [BIN], stderr: 'ignore' }));
  try {
    const { tools } = await client.listTools();
    assert.equal(tools.length, 2);
    for (const tool of tools) {
      assert.ok(agents.includes(`\`${tool.name}\``) || agents.includes(`### ${tool.name}`), `lacks ${tool.name}`);
      const { properties } = tool.inputSchema;
      const fields = [...Object.keys(properties), ...Object.keys(properties.documents.items.properties)];
      for (const field of fields) assert.ok(agents.includes(`\`${field}\``), `AGENTS.md lacks ${field}`);
    }
  } finally {
    await client.close();
  }
  for (const flag of ['--json', '--strict', '--help', 'demo', 'scan <folder>']) assert.ok(agents.includes(flag));
  for (const step of ['Knowledge', 'Sources', 'MCPs', 'Add MCP', 'Add Custom MCP', 'Command']) {
    assert.ok(agents.includes(step), `AGENTS.md lacks the Chiron step ${step}`);
  }
});

test('README.md and AGENTS.md hold prose unwrapped and no count of tests', async () => {
  for (const file of ['README.md', 'AGENTS.md']) {
    const text = await read(file);
    const prose = text.replace(/```[\s\S]*?```/g, '').replace(/<[^>]+>/g, '');
    for (const line of prose.split('\n')) {
      assert.ok(!/^[a-z]/.test(line), `${file}: a sentence seems to continue on a new line: ${line.slice(0, 40)}`);
    }
    assert.doesNotMatch(text, /\b\d+ tests\b/i);
  }
});
