import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { loadDocuments } from '../src/load.js';

test('loadDocuments returns the wanted files, relative and sorted', async () => {
  const root = await mkdtemp(join(tmpdir(), 'achilles-heel-'));
  const files = {
    'README.md': '# Readme\n',
    'Zeta.MD': 'upper-case extension\n',
    'guide.mdx': 'guide\n',
    'notes.txt': 'notes\n',
    'package.json': '{ "name": "sample" }\n',
    'index.js': 'export {};\n',
    'image.png': 'not text',
    'docs/setup.md': 'setup\n',
    'docs/deep/er/run.md': 'run\n',
    'docs/script.js': 'export {};\n',
    'node_modules/pkg/README.md': 'skipped\n',
    '.git/notes.md': 'skipped\n',
    'dist/a.md': 'skipped\n',
    'build/a.md': 'skipped\n',
    'out/a.md': 'skipped\n',
    'coverage/a.md': 'skipped\n',
    'docs/node_modules/pkg/a.md': 'skipped\n',
  };
  try {
    for (const [path, text] of Object.entries(files)) {
      await mkdir(dirname(join(root, path)), { recursive: true });
      await writeFile(join(root, path), text);
    }
    const documents = await loadDocuments(root);
    assert.deepEqual(
      documents.map((d) => d.path),
      ['README.md', 'Zeta.MD', 'docs/deep/er/run.md', 'docs/setup.md', 'guide.mdx', 'notes.txt', 'package.json'],
    );
    for (const doc of documents) {
      assert.deepEqual(Object.keys(doc), ['path', 'text']);
      assert.equal(doc.text, files[doc.path]);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
