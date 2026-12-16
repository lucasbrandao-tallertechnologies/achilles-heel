import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { findWeakSpots, suggestAgents } from '../src/core/index.js';
import { loadDocuments } from '../src/load.js';

const BIN = fileURLToPath(new URL('../bin/achilles-heel.js', import.meta.url));
const SAMPLE = fileURLToPath(new URL('../examples/olive-grove', import.meta.url));

let client;
let documents;

before(async () => {
  documents = await loadDocuments(SAMPLE);
  client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [BIN], stderr: 'ignore' }));
});

after(() => client.close());

// What the library gives today, taken before and after a call, in case midnight passes meanwhile.
async function around(call, expected) {
  const before = expected();
  const result = await call();
  return { result, allowed: [before, expected()] };
}

const parts = (result) => ({ markdown: result.content[0].text, json: JSON.parse(result.content[1].text) });

test('with no arguments only protocol messages reach stdout', async () => {
  const child = spawn(process.execPath, [BIN], { stdio: ['pipe', 'pipe', 'pipe'] });
  let stdout = '';
  child.stdout.on('data', (chunk) => (stdout += chunk));
  const send = (message) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
  send({ id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'raw', version: '1' } } });
  send({ method: 'notifications/initialized' });
  send({ id: 2, method: 'tools/list' });
  send({ id: 3, method: 'tools/call', params: { name: 'find_weak_spots', arguments: {} } });
  const exited = new Promise((resolve) => child.once('exit', resolve));
  const deadline = Date.now() + 15000;
  try {
    while (!stdout.includes('"id":3')) {
      assert.ok(Date.now() < deadline, 'the server did not answer in 15 seconds');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  } finally {
    child.kill();
    await exited;
  }
  const lines = stdout.split('\n').filter(Boolean);
  assert.equal(lines.length, 3);
  for (const line of lines) assert.equal(JSON.parse(line).jsonrpc, '2.0');
});

test('tools/list returns exactly the two tools with their input schemas', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name).sort(), ['find_weak_spots', 'suggest_agents']);
  for (const tool of tools) {
    assert.equal(tool.inputSchema.type, 'object');
    assert.deepEqual(Object.keys(tool.inputSchema.properties).sort(), ['documents', 'project', 'root', 'stale_after_days']);
    assert.deepEqual(tool.inputSchema.required ?? [], []);
    assert.deepEqual(Object.keys(tool.inputSchema.properties.documents.items.properties), ['path', 'text', 'updated']);
    assert.deepEqual(tool.inputSchema.properties.documents.items.required, ['path', 'text']);
    assert.match(tool.description, /before planning a milestone/);
    assert.match(tool.description, /again after the documents change/);
  }
});

test('find_weak_spots with documents returns Markdown and the library report', async () => {
  const { result, allowed } = await around(
    () => client.callTool({ name: 'find_weak_spots', arguments: { documents, project: 'olive-grove' } }),
    () => findWeakSpots(documents, { project: 'olive-grove', now: new Date() }),
  );
  const { markdown, json } = parts(result);
  assert.equal(result.isError, undefined);
  assert.ok(allowed.some((report) => JSON.stringify(report) === JSON.stringify(json)));
  assert.deepEqual(result.structuredContent, json);
  assert.ok(markdown.includes('# Weak spots in olive-grove'));
  assert.ok(json.findings.some((f) => f.id === 'stale.old-date.docs-architecture-md'), 'the date was passed on');
});

test('find_weak_spots with root returns the same report, named after the folder', async () => {
  const { result, allowed } = await around(
    () => client.callTool({ name: 'find_weak_spots', arguments: { root: SAMPLE } }),
    () => findWeakSpots(documents, { project: 'olive-grove', now: new Date() }),
  );
  assert.ok(allowed.some((report) => JSON.stringify(report) === JSON.stringify(parts(result).json)));
  const named = await client.callTool({ name: 'find_weak_spots', arguments: { root: SAMPLE, project: 'mine' } });
  assert.equal(parts(named).json.project, 'mine');
});

test('documents win over root, and stale_after_days is passed on', async () => {
  const small = [{ path: 'README.md', text: '# Sample\n\nLast updated: 2026-12-01\n' }];
  const result = await client.callTool({ name: 'find_weak_spots', arguments: { documents: small, root: SAMPLE, stale_after_days: 1 } });
  const { json } = parts(result);
  assert.equal(json.summary.documents, 1);
  assert.equal(json.project, 'unnamed');
  assert.ok(json.findings.some((f) => f.id.startsWith('stale.old-date.')));
});

test('suggest_agents returns Markdown and the library suggestions', async () => {
  const { result, allowed } = await around(
    () => client.callTool({ name: 'suggest_agents', arguments: { documents, project: 'olive-grove' } }),
    () => suggestAgents(documents, { project: 'olive-grove', now: new Date() }),
  );
  const { markdown, json } = parts(result);
  assert.ok(allowed.some((suggestions) => JSON.stringify(suggestions) === JSON.stringify(json)));
  assert.ok(markdown.includes('# Suggested agents for olive-grove'));
  assert.ok(json.agents.length > 0);
});

test('neither documents nor root is an error result that names both, and the server keeps running', async () => {
  for (const name of ['find_weak_spots', 'suggest_agents']) {
    const result = await client.callTool({ name, arguments: {} });
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /documents/);
    assert.match(result.content[0].text, /root/);
  }
  const unreadable = await client.callTool({ name: 'find_weak_spots', arguments: { root: `${SAMPLE}-missing` } });
  assert.equal(unreadable.isError, true);
  const broken = await client.callTool({ name: 'find_weak_spots', arguments: { documents: [{ path: 'a.md' }] } });
  assert.equal(broken.isError, true);
  const again = await client.callTool({ name: 'find_weak_spots', arguments: { root: SAMPLE } });
  assert.equal(again.isError, undefined);
});
