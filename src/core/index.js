import { posix } from 'node:path';
import { MANIFEST, parse, uniqueSlugs, validateDocuments } from './text.js';
import { sortFindings, verdict } from './report.js';
import { brokenLinks, missingCategories } from './missing.js';
import { manifestDisagreements, oldDates, placeholders } from './stale.js';
import { contradictions } from './facts.js';

export function findWeakSpots(documents, options = {}) {
  validateDocuments(documents);

  const manifest = documents.find((doc) => doc.path === MANIFEST);
  // Sorted by path, so the report does not depend on the order of the input.
  const docs = documents
    .filter((doc) => posix.basename(doc.path) !== MANIFEST)
    .map(parse)
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const slugs = uniqueSlugs(docs.map((doc) => doc.path));
  for (const doc of docs) doc.slug = slugs.get(doc.path);
  const paths = new Set(documents.map((doc) => doc.path));

  const findings = sortFindings([
    ...missingCategories(docs),
    ...brokenLinks(docs, paths),
    ...oldDates(docs, options.now, options.staleAfterDays ?? 180),
    ...placeholders(docs),
    ...manifestDisagreements(docs, manifest),
    ...contradictions(docs),
  ]);

  const count = (kind) => findings.filter((f) => f.kind === kind).length;
  const missing = count('missing');
  const stale = count('stale');
  const contradictionCount = count('contradiction');

  return {
    project: options.project ?? 'unnamed',
    summary: {
      documents: documents.length,
      missing,
      stale,
      contradictions: contradictionCount,
      verdict: verdict(contradictionCount, missing + stale),
    },
    findings,
  };
}

export { suggestAgents } from './suggest.js';
