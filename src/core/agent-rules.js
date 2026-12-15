// Everything that decides which agents are suggested. Read top to bottom.

// A language is detected by a dependency in the root package.json or by a word in the documents.
// A root package.json on its own means JavaScript (see suggest.js).
export const LANGUAGES = [
  { name: 'JavaScript', deps: [], text: /\b(?:node|npm|pnpm|yarn)\b/i },
  { name: 'TypeScript', deps: ['typescript'], text: /\b(?:typescript|tsconfig)\b/i },
  { name: 'Python', deps: [], text: /\b(?:python|pip install|pytest)\b/i },
];

// Matched against package.json dependencies when there is one, otherwise against the text.
// Express and React are matched with their capital letter: both are also everyday verbs.
export const FRAMEWORKS = [
  { name: 'Express', dep: 'express', text: /\bExpress\b/, frontend: false },
  { name: 'Fastify', dep: 'fastify', text: /\bFastify\b/i, frontend: false },
  { name: 'React', dep: 'react', text: /\bReact\b/, frontend: true },
  { name: 'Vue', dep: 'vue', text: /\bVue\b/i, frontend: true },
  { name: 'Svelte', dep: 'svelte', text: /\bSvelte\b/i, frontend: true },
];

export const FRONTEND_WORDS = /\b(?:[Ff]ront[ -]?end|[Uu]ser interface|UI|[Bb]rowser|CSS|HTML)\b/;

export const DOCS_HEAVY_AT = 20;

const isContradiction = (id) => id.startsWith('contradiction.');

// In this order. `when` decides whether the agent is suggested,
// `waits` which findings must be fixed before it starts.
export const AGENTS = [
  {
    name: 'reviewer',
    when: () => true,
    role: 'Checks each change against what the documents say.',
    instructions: (project) =>
      `You review changes to ${project}. Read the project's documents first, then the change. ` +
      'Say whether the change matches what the documents say, and name the document and line when it does not. ' +
      'Do not edit code or documents yourself.',
    model_tier: 'large',
    tier_reason: 'Review is judgment: it decides whether a change matches what the documents say.',
    waits: isContradiction,
  },
  {
    name: 'builder',
    when: (detected) => detected.languages.length > 0,
    role: 'Writes the code for one work order at a time.',
    instructions: (project, detected) =>
      `You build ${project} in ${detected.languages.join(' and ')}. ` +
      'Read the setup and run instructions and the work order before you write code. ' +
      'Build what the work order asks for and nothing else. ' +
      (detected.has_frontend ? 'For front end work, follow the patterns the existing pages use. ' : '') +
      'Do not change the documents; when they disagree with the work order, stop and ask.',
    model_tier: 'medium',
    tier_reason: 'Building from a clear work order needs care more than judgment.',
    waits: (id) =>
      isContradiction(id) || id === 'missing.setup' || id === 'missing.run' || id.startsWith('stale.manifest.'),
  },
  {
    name: 'test-builder',
    when: (detected) => detected.has_tests,
    role: 'Writes and runs the tests for each work order.',
    instructions: (project) =>
      `You write tests for ${project}. Read the testing instructions and the work order first. ` +
      'Add tests for what the work order changes and run them with the documented test command. ' +
      'Do not change the code under test, and do not weaken a test to make it pass.',
    model_tier: 'medium',
    tier_reason: 'Writing tests from a clear work order is building, not judgment.',
    waits: (id) => id === 'contradiction.test-command' || id === 'missing.testing',
  },
  {
    name: 'docs-keeper',
    when: () => true,
    role: 'Keeps the documents tidy.',
    instructions: (project) =>
      `You keep the documents of ${project} tidy. Read the weak spot report first. ` +
      'Fix broken links, update dates and remove placeholders. ' +
      'Do not decide between two documents that disagree; leave that to a person.',
    model_tier: 'small',
    tier_reason: 'The work is mechanical: fixing links, updating dates, removing placeholders.',
    waits: () => false,
  },
];

export const NOTES = {
  noTests: 'no test setup found, so no test builder suggested',
  noLanguage: 'no language detected, so no code builder suggested',
};
