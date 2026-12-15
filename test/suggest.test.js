import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { findWeakSpots, suggestAgents } from '../src/core/index.js';
import { loadDocuments } from '../src/load.js';

const NO_TESTS = 'no test setup found, so no test builder suggested';
const NO_LANGUAGE = 'no language detected, so no code builder suggested';

const names = (result) => result.agents.map((agent) => agent.name);
const agent = (result, name) => result.agents.find((a) => a.name === name);

const javascriptProject = [
  { path: 'README.md', text: '# Ledger\n\nRequires Node 18.\n\n## Testing\n\nRun `npm test`.\n' },
  { path: 'CONTRIBUTING.md', text: '# Contributing\n\nUse Node 20 or newer.\n' },
];

const notesOnly = [
  { path: 'notes.md', text: '# Meeting notes\n\nWe agreed to plant more trees.\n' },
  { path: 'plan.txt', text: 'Order the saplings in spring.\n' },
];

test('a JavaScript project with a test command and a contradiction gets four agents', () => {
  const result = suggestAgents(javascriptProject, { project: 'ledger' });
  assert.equal(result.project, 'ledger');
  assert.deepEqual(names(result), ['reviewer', 'builder', 'test-builder', 'docs-keeper']);
  assert.deepEqual(
    result.agents.map((a) => a.model_tier),
    ['large', 'medium', 'medium', 'small'],
  );
  assert.deepEqual(result.detected.languages, ['JavaScript']);
  assert.equal(result.detected.has_tests, true);
  assert.ok(agent(result, 'reviewer').wait_for.includes('contradiction.node-version'));
  assert.ok(agent(result, 'builder').wait_for.includes('contradiction.node-version'));
  assert.deepEqual(agent(result, 'docs-keeper').wait_for, []);
  assert.ok(!result.notes.includes(NO_TESTS));
});

test('documents with no language signal get two agents and both notes', () => {
  const result = suggestAgents(notesOnly);
  assert.deepEqual(names(result), ['reviewer', 'docs-keeper']);
  assert.deepEqual(result.detected.languages, []);
  assert.equal(result.detected.docs_heavy, true);
  assert.ok(result.notes.includes(NO_TESTS));
  assert.ok(result.notes.includes(NO_LANGUAGE));
});

test('a front-end framework in package.json sets has_frontend and changes the builder', () => {
  const manifest = { name: 'shop', dependencies: { react: '^18.2.0' }, scripts: { test: 'node --test' } };
  const result = suggestAgents([
    { path: 'README.md', text: '# Shop\n\nA small shop.\n' },
    { path: 'package.json', text: JSON.stringify(manifest) },
  ]);
  assert.equal(result.detected.has_frontend, true);
  assert.deepEqual(result.detected.frameworks, ['React']);
  assert.deepEqual(result.detected.languages, ['JavaScript']);
  assert.equal(result.detected.has_tests, true);
  assert.match(agent(result, 'builder').instructions, /front end/);
});

test('without a front end the builder instructions do not mention one', () => {
  const result = suggestAgents(javascriptProject);
  assert.equal(result.detected.has_frontend, false);
  assert.doesNotMatch(agent(result, 'builder').instructions, /front end/);
});

test('an invalid package.json counts as absent', () => {
  const result = suggestAgents([...notesOnly, { path: 'package.json', text: '{ not json' }]);
  assert.deepEqual(result.detected.languages, []);
  assert.deepEqual(names(result), ['reviewer', 'docs-keeper']);
});

test('twenty documents are docs heavy even with a language', () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ path: `docs/page-${i}.md`, text: '# Page\n\nRun npm start.\n' }));
  assert.equal(suggestAgents(many).detected.docs_heavy, true);
  assert.equal(suggestAgents(many.slice(1)).detected.docs_heavy, false);
});

test('the result has the shape of the contract', () => {
  for (const documents of [javascriptProject, notesOnly, []]) {
    const result = suggestAgents(documents);
    assert.deepEqual(Object.keys(result), ['project', 'detected', 'agents', 'notes']);
    assert.deepEqual(Object.keys(result.detected), [
      'languages',
      'frameworks',
      'has_tests',
      'has_frontend',
      'docs_heavy',
    ]);
    assert.ok(Array.isArray(result.notes));
    assert.ok(result.agents.length >= 2 && result.agents.length <= 4);
    for (const a of result.agents) {
      assert.deepEqual(Object.keys(a), ['name', 'role', 'instructions', 'model_tier', 'tier_reason', 'wait_for']);
      for (const key of ['name', 'role', 'instructions', 'tier_reason']) {
        assert.equal(typeof a[key], 'string');
        assert.notEqual(a[key], '');
      }
      assert.ok(['large', 'medium', 'small'].includes(a.model_tier));
      assert.ok(Array.isArray(a.wait_for));
    }
  }
});

test('two runs give the same result', () => {
  assert.deepEqual(suggestAgents(javascriptProject), suggestAgents(javascriptProject));
});

test('an invalid input entry throws the same error as findWeakSpots', () => {
  const bad = [{ path: 'README.md' }];
  let expected;
  try {
    findWeakSpots(bad);
  } catch (error) {
    expected = error;
  }
  assert.ok(expected instanceof TypeError);
  assert.throws(() => suggestAgents(bad), { name: 'TypeError', message: expected.message });
});

const root = fileURLToPath(new URL('../examples/olive-grove', import.meta.url));
const options = { project: 'olive-grove', now: '2026-06-01' };

test('olive-grove gets a reviewer, a builder and a docs keeper', async () => {
  const documents = await loadDocuments(root);
  const result = suggestAgents(documents, options);
  const ids = findWeakSpots(documents, options).findings.map((finding) => finding.id);

  assert.ok(result.agents.length >= 2 && result.agents.length <= 4);
  assert.deepEqual(names(result), ['reviewer', 'builder', 'docs-keeper']);
  assert.equal(agent(result, 'test-builder'), undefined);
  for (const a of result.agents) {
    for (const id of a.wait_for) assert.ok(ids.includes(id), `${a.name} waits for unknown id ${id}`);
  }
  assert.deepEqual(agent(result, 'reviewer').wait_for, [
    'contradiction.node-version',
    'contradiction.package-manager',
  ]);
  assert.ok(result.notes.includes(NO_TESTS));
  assert.deepEqual(result.detected, {
    languages: ['JavaScript'],
    frameworks: [],
    has_tests: false,
    has_frontend: false,
    docs_heavy: false,
  });
});
