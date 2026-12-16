// Pure renderings of a report (findWeakSpots) and of suggestions (suggestAgents).
// Text is for the terminal: plain and aligned, with colour only when `color` is true.
// Markdown is for an agent to show a person.

const ANSI = { bold: '1', red: '31', yellow: '33', dim: '2' };

function painter(color) {
  return (style, text) => (color ? `\u001b[${ANSI[style]}m${text}\u001b[0m` : text);
}

const SEVERITY_STYLE = { high: 'red', medium: 'yellow', low: 'dim' };

// Rows of [label, value] with the values lined up. A value may be several lines.
function labelled(rows, indent, paint) {
  const width = Math.max(...rows.map(([label]) => label.length));
  const pad = ' '.repeat(indent);
  return rows.flatMap(([label, value]) => {
    const [first, ...rest] = value;
    return [
      `${pad}${paint('dim', label.padEnd(width))}  ${first}`,
      ...rest.map((line) => `${pad}${' '.repeat(width)}  ${line}`),
    ];
  });
}

function evidenceLines(finding) {
  if (finding.evidence.length === 0) return ['none; the title says where the tool looked'];
  const places = finding.evidence.map((item) => `${item.path}:${item.line}`);
  const width = Math.max(...places.map((place) => place.length));
  return finding.evidence.map((item, i) => `${places[i].padEnd(width)}  ${item.quote}`);
}

export function renderReportText(report, { color = false } = {}) {
  const paint = painter(color);
  const { summary } = report;
  const lines = [
    paint('bold', `Achilles Heel report for ${report.project}`),
    '',
    paint('bold', summary.verdict),
    '',
    ...labelled(
      [
        ['Documents', [String(summary.documents)]],
        ['Contradictions', [String(summary.contradictions)]],
        ['Missing', [String(summary.missing)]],
        ['Stale', [String(summary.stale)]],
      ],
      0,
      paint,
    ),
  ];
  if (report.findings.length > 0) lines.push('', paint('bold', 'Findings'));
  for (const finding of report.findings) {
    lines.push(
      '',
      paint('bold', finding.id),
      ...labelled(
        [
          ['Title', [finding.title]],
          ['Kind', [`${finding.kind}, ${paint(SEVERITY_STYLE[finding.severity], finding.severity)} severity`]],
          ['Fix', [finding.fix]],
          ['Who can fix', [finding.who_can_fix]],
          ['Evidence', evidenceLines(finding)],
        ],
        2,
        paint,
      ),
    );
  }
  return lines.join('\n') + '\n';
}

export function renderAgentsText(suggestions, { color = false } = {}) {
  const paint = painter(color);
  const { detected } = suggestions;
  const list = (items) => (items.length > 0 ? items.join(', ') : 'none');
  const lines = [
    paint('bold', 'Suggested agents'),
    '',
    ...labelled(
      [
        ['Languages', [list(detected.languages)]],
        ['Frameworks', [list(detected.frameworks)]],
        ['Tests found', [detected.has_tests ? 'yes' : 'no']],
      ],
      0,
      paint,
    ),
  ];
  for (const agent of suggestions.agents) {
    lines.push(
      '',
      paint('bold', agent.name),
      ...labelled(
        [
          ['Role', [agent.role]],
          ['Model tier', [`${agent.model_tier} (${agent.tier_reason})`]],
          ['Instructions', [agent.instructions]],
          ['Wait for', [list(agent.wait_for)]],
        ],
        2,
        paint,
      ),
    );
  }
  if (suggestions.notes.length > 0) {
    lines.push('', paint('bold', 'Notes'), ...suggestions.notes.map((note) => `  ${note}`));
  }
  return lines.join('\n') + '\n';
}

// A code span that survives backticks inside the text.
function code(text) {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const ticks = '`'.repeat(longest + 1);
  return `${ticks} ${text} ${ticks}`;
}

export function renderReportMarkdown(report) {
  const { summary } = report;
  const lines = [
    `# Weak spots in ${report.project}`,
    '',
    `**${summary.verdict}**`,
    '',
    `- Documents: ${summary.documents}`,
    `- Contradictions: ${summary.contradictions}`,
    `- Missing: ${summary.missing}`,
    `- Stale: ${summary.stale}`,
  ];
  for (const finding of report.findings) {
    lines.push(
      '',
      `## ${finding.id}`,
      '',
      finding.title,
      '',
      `- Kind: ${finding.kind}`,
      `- Severity: ${finding.severity}`,
      `- Fix: ${finding.fix}`,
      `- Who can fix: ${finding.who_can_fix}`,
    );
    if (finding.evidence.length === 0) {
      lines.push('- Evidence: none; the title says where the tool looked');
    } else {
      lines.push('- Evidence:');
      for (const item of finding.evidence) {
        lines.push(`  - ${code(`${item.path}:${item.line}`)} ${code(item.quote)}`);
      }
    }
  }
  return lines.join('\n') + '\n';
}

export function renderAgentsMarkdown(suggestions) {
  const { detected } = suggestions;
  const list = (items) => (items.length > 0 ? items.join(', ') : 'none');
  const lines = [
    `# Suggested agents for ${suggestions.project}`,
    '',
    `- Languages: ${list(detected.languages)}`,
    `- Frameworks: ${list(detected.frameworks)}`,
    `- Tests found: ${detected.has_tests ? 'yes' : 'no'}`,
  ];
  for (const agent of suggestions.agents) {
    lines.push(
      '',
      `## ${agent.name}`,
      '',
      agent.role,
      '',
      `- Model tier: ${agent.model_tier} (${agent.tier_reason})`,
      `- Instructions: ${agent.instructions}`,
      `- Wait for: ${list(agent.wait_for)}`,
    );
  }
  if (suggestions.notes.length > 0) {
    lines.push('', '## Notes', '', ...suggestions.notes.map((note) => `- ${note}`));
  }
  return lines.join('\n') + '\n';
}
