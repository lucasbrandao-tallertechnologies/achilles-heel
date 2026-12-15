import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findWeakSpots } from '../src/core/index.js';

const good = { path: 'README.md', text: '# Readme\n' };

test('an entry without a path is named by its index', () => {
  assert.throws(() => findWeakSpots([good, { text: 'x' }]), {
    name: 'TypeError',
    message: 'documents[1] has no path',
  });
  assert.throws(() => findWeakSpots([{ path: '', text: 'x' }]), {
    name: 'TypeError',
    message: 'documents[0] has no path',
  });
});

test('an entry without text is named by its index and path', () => {
  assert.throws(() => findWeakSpots([good, good, { path: 'docs/a.md' }]), {
    name: 'TypeError',
    message: 'documents[2] ("docs/a.md") has no text',
  });
});

test('an empty text is valid', () => {
  assert.equal(findWeakSpots([{ path: 'a.md', text: '' }]).summary.documents, 1);
});

test('a non-array is rejected', () => {
  for (const value of [undefined, null, 'README.md', { path: 'a.md', text: '' }]) {
    assert.throws(() => findWeakSpots(value), TypeError);
  }
});
