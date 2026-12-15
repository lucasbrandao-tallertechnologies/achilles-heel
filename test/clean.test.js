import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

import { findWeakSpots } from '../src/core/index.js';
import { loadDocuments } from '../src/load.js';

const root = fileURLToPath(new URL('./fixtures/clean', import.meta.url));

test('a clean project has no weak spots', async () => {
  const documents = await loadDocuments(root);
  assert.equal(documents.length, 5);

  const report = findWeakSpots(documents, { project: 'clean', now: '2026-06-01' });

  assert.deepEqual(report.findings, []);
  assert.equal(report.summary.missing, 0);
  assert.equal(report.summary.stale, 0);
  assert.equal(report.summary.contradictions, 0);
  assert.equal(report.summary.verdict, 'No weak spots found.');
});
