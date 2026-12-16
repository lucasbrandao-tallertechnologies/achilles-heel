import { quote } from './text.js';

const MANAGER = '(?<![\\w-])(npm|pnpm|yarn|bun)\\s+';
// Global installs set up a tool, they do not say how the project is installed.
const NOT_GLOBAL = '(?!.*\\s(?:-g|--global)(?![\\w-]))';
// A licence family, then a version if there is one: "Apache License, Version 2.0", "Apache-2.0", "GPLv3",
// "BSD 3-Clause", "Mozilla Public License 2.0", "GNU Lesser General Public License, version 2.1".
const LICENCE_NAME =
  '\\[?`?((?:(?:GNU\\s+)?(?:Lesser\\s+|Affero\\s+)?General\\s+Public\\s+licen[cs]e|Mozilla\\s+Public\\s+licen[cs]e|' +
  '(?:GNU\\s+)?(?:MIT|ISC|Apache|BSD|GPL|LGPL|AGPL|MPL|Unlicense))' +
  '(?:[-\\s]*(?:licen[cs]e)?,?[-\\s]*(?:v(?:ersion)?\\s*)?\\d[\\w.]*(?:-clause)?|\\b))';
// Another service named before the port: that port is not the project's own.
const OTHER_SERVICE = /\b(?:database|db|postgres(?:ql)?|mysql|mariadb|mongo(?:db)?|redis|memcached|cache|broker|rabbitmq|kafka|queue|elasticsearch|nginx|apache|caddy|traefik|haproxy|proxy|load balancer)\b/i;

// Licence families by how they are written; the first that matches wins ("LGPL" before "GPL").
const FAMILIES = [
  [/LGPL|Lesser/i, 'LGPL'],
  [/AGPL|Affero/i, 'AGPL'],
  [/GPL|General/i, 'GPL'],
  [/MPL|Mozilla/i, 'MPL'],
  [/BSD/i, 'BSD'],
  [/Apache/i, 'Apache'],
  [/MIT/i, 'MIT'],
  [/ISC/i, 'ISC'],
  [/Unlicense/i, 'Unlicense'],
];

// The SPDX id of a licence as written, for the families we know.
function spdx(written) {
  const name = FAMILIES.find(([pattern]) => pattern.test(written))[1];
  const number = /\d+(?:\.\d+)?/.exec(written)?.[0];
  if (name === 'MIT' || name === 'ISC' || name === 'Unlicense' || !number) return name;
  if (name === 'BSD') return `BSD-${number}-Clause`;
  return `${name}-${number.includes('.') ? number : `${number}.0`}`;
}

// One entry per fact: `pattern` finds it on a line, `value` normalises the match.
const FACTS = [
  {
    id: 'node-version',
    plural: 'Node versions',
    fix: 'Decide the Node version, state it once, and link to it from the other file.',
    pattern: /(?<![\w./-])node(?:\.?js)?(?:\s+version)?\s*(?:>=?|v|\^|~)?\s*(\d+)\b/i,
    value: (m) => m[1],
  },
  {
    id: 'package-manager',
    plural: 'package managers',
    fix: 'Decide the package manager, state it once, and use it in every command.',
    pattern: new RegExp(`${MANAGER}${NOT_GLOBAL}(?:install|i|ci|add|run|test|start|dev|build)(?![\\w-])`),
    value: (m) => m[1],
  },
  {
    id: 'install-command',
    plural: 'install commands',
    fix: 'Decide the install command, state it once, and link to it from the other file.',
    // A bare install: only flags, a backtick, punctuation or the line end may follow.
    pattern: new RegExp(`${MANAGER}${NOT_GLOBAL}(install|i|ci)(?=(?:\\s+-[\\w=-]+)*\\s*(?:[\`.,;:)'"&|#]|$))`),
    value: (m) => (m[2] === 'i' ? 'install' : m[2]),
  },
  {
    id: 'test-command',
    plural: 'test commands',
    fix: 'Decide the test command, state it once, and link to it from the other file.',
    pattern: /(?<![\w-])(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(test(?::[\w:-]+)?)(?![\w-])/,
    value: (m) => m[1],
  },
  {
    id: 'default-port',
    plural: 'default ports',
    fix: 'Decide the default port, state it once, and link to it from the other file.',
    // Only a port tied to the service itself: "default port 4100", "listens on port 4100", PORT=4100, a localhost URL.
    pattern: /\bdefault port\s*(?:is|:|=)?\s*`?(\d{2,5})\b|\b(?:(?:listens?|listening)\s+on\s+(?:port\s+)?|(?:runs?|running)\s+on\s+port\s+)`?(\d{2,5})\b|\bPORT=(\d{2,5})\b|\bhttps?:\/\/(?:localhost|127\.0\.0\.1):(\d{2,5})\b/i,
    value: (m) => m[1] ?? m[2] ?? m[3] ?? m[4],
    skip: (line, m) => OTHER_SERVICE.test(line.slice(0, m.index)),
  },
  {
    id: 'default-branch',
    plural: 'default branches',
    fix: 'Decide the default branch, state it once, and link to it from the other file.',
    // A name in backticks, or one of the usual names: "branch from your fork" is not a branch.
    pattern: /\b(?:default branch(?:\s+is(?:\s+(?:called|named))?|:)?|branch\s+(?:off|from))\s+(?:`([^`]+)`|(main|master|develop|trunk)\b)/i,
    value: (m) => m[1] ?? m[2],
  },
  {
    id: 'licence',
    plural: 'licences',
    fix: 'Decide the licence, state it once, and link to it from the other file.',
    pattern: new RegExp(
      `\\blicen[cs]e[*_]*\\s*:[*_]*\\s*${LICENCE_NAME}|\\b(?:licen[cs]ed|released)\\s+under\\s+(?:the\\s+(?:terms\\s+of\\s+the\\s+)?|an?\\s+)?${LICENCE_NAME}`,
      'i',
    ),
    value: (m) => spdx(m[1] ?? m[2]),
  },
];

export function extractFacts(docs) {
  const facts = {};
  for (const fact of FACTS) {
    facts[fact.id] = [];
    for (const doc of docs) {
      doc.lines.forEach((line, i) => {
        const match = !doc.inData[i] && fact.pattern.exec(line);
        if (!match || fact.skip?.(line, match)) return;
        facts[fact.id].push({
          value: fact.value(match),
          path: doc.path,
          line: i + 1,
          quote: quote(line, match.index),
        });
      });
    }
  }
  return facts;
}

export function contradictions(docs) {
  const facts = extractFacts(docs);
  const findings = [];
  for (const fact of FACTS) {
    const first = new Map();
    for (const found of facts[fact.id]) {
      if (!first.has(found.value)) first.set(found.value, found);
    }
    if (first.size < 2) continue;
    findings.push({
      id: `contradiction.${fact.id}`,
      kind: 'contradiction',
      severity: 'high',
      title: `${first.size === 2 ? 'Two' : first.size} ${fact.plural} are documented`,
      evidence: [...first.values()].map(({ path, line, quote }) => ({ path, line, quote })),
      fix: fact.fix,
      who_can_fix: 'person',
    });
  }
  return findings;
}
