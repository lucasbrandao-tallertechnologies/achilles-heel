export const MANIFEST = 'package.json';

const QUOTE_MAX = 120;
// Blocks of data samples: what they say is not a statement about the project.
const DATA_FENCES = new Set(['json', 'jsonc', 'yaml', 'yml', 'toml', 'xml', 'csv']);

export function validateDocuments(documents) {
  if (!Array.isArray(documents)) throw new TypeError('documents must be an array');
  documents.forEach((doc, i) => {
    if (typeof doc?.path !== 'string' || doc.path === '') {
      throw new TypeError(`documents[${i}] has no path`);
    }
    if (typeof doc.text !== 'string') {
      throw new TypeError(`documents[${i}] ("${doc.path}") has no text`);
    }
  });
}

export function parse(doc) {
  const lines = doc.text.split(/\r?\n/);

  let frontMatterEnd = 0;
  if (lines[0].trim() === '---') {
    const close = lines.findIndex((line, i) => i > 0 && line.trim() === '---');
    if (close > 0) frontMatterEnd = close + 1;
  }

  const inCode = [];
  const inData = [];
  const headings = [];
  let fence = null; // the marker that opened the current block
  let data = false; // whether that block is a data block
  lines.forEach((line, i) => {
    const marker = i >= frontMatterEnd && line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
    if (fence) {
      inCode[i] = true;
      inData[i] = data;
      // A block closes on the same character, at least as long, with nothing after it.
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && line.trim() === marker) {
        fence = null;
      }
      return;
    }
    if (marker) {
      fence = marker;
      data = DATA_FENCES.has(line.trim().slice(marker.length).trim().split(/[\s{]/)[0].toLowerCase());
    }
    inCode[i] = Boolean(marker);
    inData[i] = Boolean(marker) && data;
    if (marker || i < frontMatterEnd) return;
    const heading = line.match(/^ {0,3}(#{1,6})(?:\s+(.*))?$/);
    if (heading) {
      const text = (heading[2] ?? '').replace(/(^|\s)#+\s*$/, '').trim();
      headings.push({ line: i + 1, level: heading[1].length, text });
    }
  });

  return { path: doc.path, text: doc.text, updated: doc.updated, lines, inCode, inData, headings, frontMatterEnd };
}

export function quote(line, index = 0) {
  const trimmed = line.trim();
  if (trimmed.length <= QUOTE_MAX) return trimmed;
  const start = Math.max(0, Math.min(index - QUOTE_MAX / 2, line.length - QUOTE_MAX));
  return line.slice(start, start + QUOTE_MAX).trim();
}

export function slug(path) {
  return path.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// The line with each inline code span replaced by spaces, so indexes still match the line.
export function blankInlineCode(line) {
  return line.replace(/(`+)(?!`).*?(?<!`)\1(?!`)/g, (span) => ' '.repeat(span.length));
}

// An id slug for each path: the plain slug, unless another path has the same one.
// Colliding paths get a short hash of the whole path, so ids do not depend on the input order.
export function uniqueSlugs(paths) {
  const groups = new Map();
  for (const path of new Set(paths)) {
    const base = slug(path);
    groups.set(base, [...(groups.get(base) ?? []), path]);
  }
  const slugs = new Map();
  for (const [base, group] of groups) {
    for (const path of group) slugs.set(path, group.length === 1 ? base : `${base}-${hash(path)}`);
  }
  return slugs;
}

// FNV-1a, 32 bits, in base 36.
function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}
