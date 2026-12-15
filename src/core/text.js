export const MANIFEST = 'package.json';

const QUOTE_MAX = 120;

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
  const headings = [];
  let fence = null; // the marker that opened the current block
  lines.forEach((line, i) => {
    const marker = i >= frontMatterEnd && line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
    if (fence) {
      inCode[i] = true;
      // A block closes on the same character, at least as long, with nothing after it.
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && line.trim() === marker) {
        fence = null;
      }
      return;
    }
    if (marker) fence = marker;
    inCode[i] = Boolean(marker);
    if (marker || i < frontMatterEnd) return;
    const heading = line.match(/^ {0,3}(#{1,6})(?:\s+(.*))?$/);
    if (heading) {
      const text = (heading[2] ?? '').replace(/(^|\s)#+\s*$/, '').trim();
      headings.push({ line: i + 1, level: heading[1].length, text });
    }
  });

  return { path: doc.path, text: doc.text, updated: doc.updated, lines, inCode, headings, frontMatterEnd };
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
