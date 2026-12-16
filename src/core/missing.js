import { posix } from 'node:path';
import { blankInlineCode, quote } from './text.js';

// `files` are stems matched at the start of a base name, `headings` are phrases
// matched as whole words in a heading. Both are printed in the finding.
export const CATEGORIES = [
  {
    id: 'overview',
    label: 'what the project is',
    files: ['readme'],
    headings: ['overview', 'about', 'introduction', 'what is'],
    fix: 'Add a README that says what the project is and who it is for.',
  },
  {
    id: 'setup',
    label: 'how to set it up',
    files: ['install', 'setup', 'getting-started'],
    headings: ['setup', 'set up', 'install', 'installation', 'installing', 'getting started', 'prerequisites'],
    fix: 'Add a setup section with the prerequisites and the install steps.',
  },
  {
    id: 'run',
    label: 'how to run it',
    files: ['usage', 'running'],
    headings: ['run', 'running', 'usage', 'quick start', 'local development', 'start', 'starting'],
    fix: 'Add a section with the command that runs the project.',
  },
  {
    id: 'testing',
    label: 'how to test it',
    files: ['testing', 'tests'],
    headings: ['test', 'tests', 'testing'],
    fix: 'Add a testing section with the command that runs the tests.',
  },
  {
    id: 'architecture',
    label: 'architecture',
    files: ['architecture', 'design'],
    headings: ['architecture', 'design', 'how it works'],
    fix: 'Add an architecture document that names the main parts and how they connect.',
  },
  {
    id: 'conventions',
    label: 'conventions',
    files: ['contributing', 'conventions', 'style'],
    headings: ['conventions', 'code style', 'style guide', 'contributing'],
    fix: 'Add a document with the conventions contributors follow.',
  },
  {
    id: 'decisions',
    label: 'decisions',
    files: ['decisions', 'adr'],
    headings: ['decisions', 'decision log', 'decision record', 'adr'],
    fix: 'Add a decision log with each decision and its reason.',
  },
  {
    id: 'agent-instructions',
    label: 'agent instructions',
    files: ['agents', 'claude', 'gemini', 'copilot-instructions'],
    headings: ['agent instructions', 'instructions for agents'],
    fix: 'Add an AGENTS.md with the instructions coding agents must follow.',
  },
];

export function coveredCategories(docs) {
  const covered = new Set();
  for (const category of CATEGORIES) {
    const phrases = new RegExp(`\\b(?:${category.headings.join('|')})\\b`, 'i');
    const hit = docs.some((doc) => {
      const name = posix.basename(doc.path).toLowerCase();
      return (
        category.files.some((stem) => name.startsWith(stem)) ||
        doc.headings.some((heading) => phrases.test(heading.text))
      );
    });
    if (hit) covered.add(category.id);
  }
  return covered;
}

export function missingCategories(docs) {
  const covered = coveredCategories(docs);
  return CATEGORIES.filter((category) => !covered.has(category.id)).map((category) => {
    const verb = /^(?:how|what) /.test(category.label) ? 'says' : 'covers';
    const headings = category.headings.map((phrase) => `"${phrase}"`).join(', ');
    return {
      id: `missing.${category.id}`,
      kind: 'missing',
      severity: 'medium',
      title: `Nothing ${verb} ${category.label} (looked for files named ${category.files.join(', ')}; headings ${headings})`,
      evidence: [],
      fix: category.fix,
      who_can_fix: 'person',
    };
  });
}

const LINK = /\[[^\]]*\]\(\s*([^)\s]+)[^)]*\)/g;

// %20 and the like; a malformed escape is left as written.
function decode(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export function brokenLinks(docs, paths) {
  const findings = [];
  for (const doc of docs) {
    const evidence = [];
    doc.lines.forEach((line, i) => {
      if (doc.inCode[i]) return;
      for (const match of blankInlineCode(line).matchAll(LINK)) {
        const target = match[1];
        // Schemes, anchors and absolute paths cannot be checked against the set.
        if (/^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(target)) continue;
        const file = decode(target.split(/[#?]/)[0]);
        if (!/\.(?:md|mdx|txt)$/i.test(file)) continue;
        const resolved = posix.join(posix.dirname(doc.path), file);
        if (resolved.startsWith('../') || paths.has(resolved)) continue;
        evidence.push({ path: doc.path, line: i + 1, quote: quote(line, match.index) });
      }
    });
    if (evidence.length === 0) continue;
    findings.push({
      id: `missing.broken-link.${doc.slug}`,
      kind: 'missing',
      severity: 'medium',
      title: `${doc.path} has ${evidence.length} broken link${evidence.length === 1 ? '' : 's'}`,
      evidence,
      fix: 'Point the link at an existing document or remove it.',
      who_can_fix: 'agent',
    });
  }
  return findings;
}
