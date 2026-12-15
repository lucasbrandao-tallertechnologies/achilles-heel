import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const SKIPPED = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'coverage']);
const WANTED = /\.(md|mdx|txt)$/i;

async function walk(root, dir, found) {
  for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
    const path = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (!SKIPPED.has(entry.name)) await walk(root, path, found);
    } else if (entry.isFile() && (entry.name === 'package.json' || WANTED.test(entry.name))) {
      found.push(path);
    }
  }
}

export async function loadDocuments(root) {
  const paths = [];
  await walk(root, '', paths);
  paths.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return Promise.all(
    paths.map(async (path) => ({ path, text: (await readFile(join(root, path), 'utf8')).replace(/^\uFEFF/, '') })),
  );
}
