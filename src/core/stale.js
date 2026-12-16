import { blankInlineCode, quote } from './text.js';
import { extractFacts } from './facts.js';

const DAY = 86400000;
const FRONT_MATTER_DATE = /^(?:updated|last_updated|lastUpdated|date)\s*:\s*["']?(\d{4}-\d{2}-\d{2})/;
const DATE_LINE = /^[\s>*_]*(?:last updated|updated)\b\D*(\d{4}-\d{2}-\d{2})/i;

// The UTC day of a Date or an ISO string, as YYYY-MM-DD.
function isoDay(value) {
  const date = new Date(value ?? NaN);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString().slice(0, 10);
}

// First date found: front matter, then a "Last updated" line, then the `updated` field.
function documentDate(doc) {
  const sources = [
    [FRONT_MATTER_DATE, (i) => i < doc.frontMatterEnd],
    [DATE_LINE, (i) => i >= doc.frontMatterEnd && !doc.inCode[i]],
  ];
  for (const [pattern, applies] of sources) {
    for (let i = 0; i < doc.lines.length; i++) {
      const match = applies(i) && pattern.exec(doc.lines[i]);
      if (match) return { date: match[1], line: i + 1, index: doc.lines[i].indexOf(match[1]) };
    }
  }
  const date = isoDay(doc.updated);
  // The field has no line of its own, so the first line is cited.
  return date && { date, line: 1, index: 0 };
}

export function oldDates(docs, now, staleAfterDays) {
  const today = isoDay(now);
  if (!today) return [];
  const findings = [];
  for (const doc of docs) {
    const found = documentDate(doc);
    if (!found) continue;
    const days = (Date.parse(today) - Date.parse(found.date)) / DAY;
    if (!(days > staleAfterDays)) continue;
    findings.push({
      id: `stale.old-date.${doc.slug}`,
      kind: 'stale',
      severity: 'low',
      title: `${doc.path} was last updated on ${found.date}, ${days} day${days === 1 ? '' : 's'} ago`,
      evidence: [{ path: doc.path, line: found.line, quote: quote(doc.lines[found.line - 1], found.index) }],
      fix: 'Review the document and update its date, or remove what no longer holds.',
      who_can_fix: 'person',
    });
  }
  return findings;
}

export function placeholders(docs) {
  const findings = [];
  for (const doc of docs) {
    const headingAt = new Map(doc.headings.map((heading) => [heading.line, heading]));
    const evidence = [];
    doc.lines.forEach((line, i) => {
      const bare = blankInlineCode(line);
      const match = !doc.inCode[i] && (bare.match(/\b(?:TODO|TBD|FIXME)\b/) ?? bare.match(/\bcoming soon\b/i));
      let index = match ? match.index : -1;
      const heading = headingAt.get(i + 1);
      if (index < 0 && heading) {
        // Empty section: nothing before the next heading of the same or a higher level.
        const next = doc.lines.findIndex((other, j) => j > i && other.trim() !== '');
        const nextHeading = headingAt.get(next + 1);
        if (next < 0 || (nextHeading && nextHeading.level <= heading.level)) index = 0;
      }
      if (index >= 0) evidence.push({ path: doc.path, line: i + 1, quote: quote(line, index) });
    });
    if (evidence.length === 0) continue;
    findings.push({
      id: `stale.placeholder.${doc.slug}`,
      kind: 'stale',
      severity: 'low',
      title: `${doc.path} has ${evidence.length} placeholder${evidence.length === 1 ? '' : 's'}`,
      evidence,
      fix: 'Fill in each placeholder or remove the section.',
      who_can_fix: 'person',
    });
  }
  return findings;
}

const RANGE_PART = /^(>=|<=|>|<|\^|~)?v?(\d+)((?:\.(?:\d+|x|\*))*)$/i;

// The major numbers one comparator of an engines range allows, as [lowest, highest], or null if it is not a form we read.
function majorSpan(part) {
  const [, op, digits, rest] = RANGE_PART.exec(part) ?? [];
  if (digits === undefined) return null;
  const major = Number(digits);
  if (op === '>=') return [major, Infinity];
  // ">18" allows 19 and up, but ">18.2" still allows some 18. "<22" stops at 21, but "<22.1" still allows 22.
  if (op === '>') return [rest === '' ? major + 1 : major, Infinity];
  if (op === '<=') return [-Infinity, major];
  if (op === '<') return [-Infinity, rest === '' ? major - 1 : major];
  return [major, major];
}

// The major numbers an engines range allows, as [lowest, highest] pairs, or null if any part is not a form we read.
// Forms: N, >=N, >N, <N, <=N, ^N, ~N, N.x, N - M, comparators joined by a space (all must hold),
// a space after the operator, and alternatives joined with ||.
function allowedMajors(range) {
  const spans = [];
  for (const alternative of range.split('||')) {
    const hyphen = /^\s*v?(\d+)\S*\s+-\s+v?(\d+)\S*\s*$/.exec(alternative);
    const parts = alternative.replace(/(>=|<=|>|<|\^|~)\s+/g, '$1').trim().split(/\s+/);
    const found = hyphen ? [[Number(hyphen[1]), Number(hyphen[2])]] : parts.map(majorSpan);
    if (found.includes(null)) return null;
    spans.push([Math.max(...found.map(([lowest]) => lowest)), Math.min(...found.map(([, highest]) => highest))]);
  }
  return spans;
}

const VERSION_LINE = /^[\s>*_#-]*(?:current version|version)\b\D*?(\d+\.\d+\.\d+)/i;

export function manifestDisagreements(docs, manifest) {
  let data;
  try {
    data = JSON.parse(manifest.text);
  } catch {
    return [];
  }
  const lines = manifest.text.split(/\r?\n/);
  const finding = (id, subject, evidence, key) => {
    if (evidence.length === 0) return [];
    const pattern = new RegExp(`"${key}"\\s*:`);
    const at = Math.max(0, lines.findIndex((line) => pattern.test(line)));
    const index = Math.max(0, lines[at].search(pattern));
    return [{
      id: `stale.manifest.${id}`,
      kind: 'stale',
      severity: 'medium',
      title: `The documents and package.json disagree on the ${subject}`,
      evidence: [...evidence, { path: manifest.path, line: at + 1, quote: quote(lines[at], index) }],
      fix: 'Update the document to match package.json.',
      who_can_fix: 'agent',
    }];
  };

  const allowed = allowedMajors(String(data?.engines?.node ?? ''));
  const nodeLines = allowed
    ? extractFacts(docs)['node-version']
        .filter((fact) => !allowed.some(([lowest, highest]) => fact.value >= lowest && fact.value <= highest))
        .map(({ path, line, quote }) => ({ path, line, quote }))
    : [];

  const versionLines = [];
  if (typeof data?.version === 'string') {
    for (const doc of docs) {
      doc.lines.forEach((line, i) => {
        const match = !doc.inCode[i] && VERSION_LINE.exec(line);
        if (match && match[1] !== data.version) {
          versionLines.push({ path: doc.path, line: i + 1, quote: quote(line, line.indexOf(match[1])) });
        }
      });
    }
  }

  return [
    ...finding('node-version', 'Node version', nodeLines, 'node'),
    ...finding('version', 'project version', versionLines, 'version'),
  ];
}
