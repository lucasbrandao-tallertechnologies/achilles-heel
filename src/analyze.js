import { basename, resolve } from 'node:path';
import { loadDocuments } from './load.js';

// Turns the input shared by the tools and the command line into documents and options.
// `documents` wins over `root`. Without either there is nothing to check.
export async function resolveInput({ documents, root, project, stale_after_days } = {}) {
  if (documents === undefined && root === undefined) {
    throw new Error('Give either documents (the text of each document) or root (a folder to read). Neither was given.');
  }
  if (documents !== undefined) {
    return { documents, project, staleAfterDays: stale_after_days };
  }
  return {
    documents: await loadDocuments(root),
    project: project ?? basename(resolve(root)),
    staleAfterDays: stale_after_days,
  };
}

// The stale-date check is skipped without `now`, so every caller passes it.
export function analysisOptions({ project, staleAfterDays }, now = new Date()) {
  return { project, now, staleAfterDays };
}
