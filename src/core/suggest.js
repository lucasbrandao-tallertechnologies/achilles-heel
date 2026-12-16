import { posix } from 'node:path';
import { findWeakSpots } from './index.js';
import { coveredCategories } from './missing.js';
import { extractFacts } from './facts.js';
import { MANIFEST, parse } from './text.js';
import { AGENTS, DOCS_HEAVY_AT, FRAMEWORKS, FRONTEND_WORDS, LANGUAGES, NOTES } from './agent-rules.js';

// The end of the text before a name: a negation word, then only spaces, punctuation or an article.
// One repetition of single-way alternatives (a character, or a whole word), so it cannot backtrack badly.
const NEGATION = /\b(?:no|not|without|instead of)(?:[\s\p{P}]|\b(?:a|an|the)\b)*$/iu;

// The root package.json as an object, or null when it is absent or invalid.
function readManifest(documents) {
  try {
    const manifest = JSON.parse(documents.find((doc) => doc.path === MANIFEST).text);
    return manifest && typeof manifest === 'object' ? manifest : null;
  } catch {
    return null;
  }
}

export function suggestAgents(documents, options = {}) {
  const report = findWeakSpots(documents, options); // also validates the input

  const manifest = readManifest(documents);
  const deps = { ...manifest?.dependencies, ...manifest?.devDependencies };
  const docs = documents.filter((doc) => posix.basename(doc.path) !== MANIFEST).map(parse);
  const inText = (pattern) => docs.some((doc) => pattern.test(doc.text));
  // A name counts unless "no", "not", "without" or "instead of" comes right before it.
  const named = (pattern) =>
    docs.some((doc) =>
      [...doc.text.matchAll(new RegExp(pattern.source, `${pattern.flags}g`))].some(
        (match) => !NEGATION.test(doc.text.slice(0, match.index)),
      ),
    );

  const languages = LANGUAGES.filter(
    (language) =>
      (manifest && language.name === 'JavaScript') || language.deps.some((dep) => dep in deps) || named(language.text),
  );
  const frameworks = FRAMEWORKS.filter((framework) => (manifest ? framework.dep in deps : named(framework.text)));

  const detected = {
    languages: languages.map((language) => language.name),
    frameworks: frameworks.map((framework) => framework.name),
    has_tests:
      Boolean(extractFacts(docs)['test-command']?.length) ||
      coveredCategories(docs).has('testing') ||
      Boolean(manifest?.scripts?.test),
    has_frontend: frameworks.some((framework) => framework.frontend) || inText(FRONTEND_WORDS),
    docs_heavy: languages.length === 0 || documents.length >= DOCS_HEAVY_AT,
  };

  const agents = AGENTS.filter((rule) => rule.when(detected)).map((rule) => ({
    name: rule.name,
    role: rule.role,
    instructions: rule.instructions(report.project, detected),
    model_tier: rule.model_tier,
    tier_reason: rule.tier_reason,
    wait_for: report.findings.map((finding) => finding.id).filter(rule.waits),
  }));

  const notes = [];
  if (!detected.has_tests) notes.push(NOTES.noTests);
  if (languages.length === 0) notes.push(NOTES.noLanguage);

  return { project: report.project, detected, agents, notes };
}
