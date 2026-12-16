import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { findWeakSpots, suggestAgents } from '../src/core/index.js';
import { loadDocuments } from '../src/load.js';
import { renderAgentsMarkdown, renderAgentsText, renderReportMarkdown, renderReportText } from '../src/render.js';

const SAMPLE = fileURLToPath(new URL('../examples/olive-grove', import.meta.url));
const options = { project: 'olive-grove', now: new Date() };
const documents = await loadDocuments(SAMPLE);
const report = findWeakSpots(documents, options);
const suggestions = suggestAgents(documents, options);

const SEVEN = [
  'contradiction.node-version',
  'contradiction.package-manager',
  'missing.agent-instructions',
  'missing.broken-link.readme-md',
  'missing.testing',
  'stale.old-date.docs-architecture-md',
  'stale.placeholder.docs-operations-md',
];

test('every finding is shown with id, kind, title, fix, who can fix and its evidence', () => {
  const text = renderReportText(report);
  const markdown = renderReportMarkdown(report);
  assert.deepEqual(report.findings.map((f) => f.id), SEVEN);
  for (const finding of report.findings) {
    for (const part of [finding.id, finding.kind, finding.title, finding.fix, finding.who_can_fix]) {
      assert.ok(text.includes(part), `text lacks ${part}`);
      assert.ok(markdown.includes(part), `markdown lacks ${part}`);
    }
    for (const { path, line, quote } of finding.evidence) {
      assert.ok(text.includes(`${path}:${line}`) && text.includes(quote));
      assert.ok(markdown.includes(`${path}:${line}`) && markdown.includes(quote));
    }
  }
  assert.ok(text.includes('Fix 2 contradictions before planning.'));
  assert.ok(markdown.includes('Fix 2 contradictions before planning.'));
});

test('findings without evidence show where the tool looked', () => {
  for (const id of ['missing.agent-instructions', 'missing.testing']) {
    const finding = report.findings.find((f) => f.id === id);
    assert.deepEqual(finding.evidence, []);
    assert.match(finding.title, /looked for files named .*headings/);
    for (const output of [renderReportText(report), renderReportMarkdown(report)]) {
      assert.ok(output.includes(finding.title));
      assert.ok(output.includes('Evidence') && output.includes('the title says where the tool looked'));
    }
  }
});

test('the text report lines up the values and the evidence', () => {
  const lines = renderReportText(report).split('\n');
  const at = lines.indexOf('contradiction.node-version');
  const block = lines.slice(at + 1, at + 8);
  const valueColumn = (line) => line.match(/^ {2}(?:Title|Kind|Fix|Who can fix|Evidence) +/)?.[0].length;
  const starts = block.map(valueColumn).filter(Boolean);
  assert.equal(new Set(starts).size, 1, 'labels are padded to one width');
  const evidence = block.filter((line) => /(?:CONTRIBUTING|README)\.md:\d+/.test(line));
  assert.equal(evidence.length, 2);
  assert.equal(evidence[0].indexOf('Use Node'), evidence[1].indexOf('Requires Node'), 'quotes start in one column');
});

test('colour is off unless asked for, and then only ANSI colour codes are added', () => {
  const plain = [renderReportText(report), renderAgentsText(suggestions), renderReportMarkdown(report), renderAgentsMarkdown(suggestions)];
  for (const output of plain) assert.ok(!output.includes('\u001b'));
  const coloured = renderReportText(report, { color: true });
  assert.ok(coloured.includes('\u001b['));
  assert.equal(coloured.replace(/\u001b\[\d+m/g, ''), renderReportText(report));
  assert.equal(
    renderAgentsText(suggestions, { color: true }).replace(/\u001b\[\d+m/g, ''),
    renderAgentsText(suggestions),
  );
});

test('the agents are shown with their role, tier, instructions and what they wait for', () => {
  for (const output of [renderAgentsText(suggestions), renderAgentsMarkdown(suggestions)]) {
    for (const agent of suggestions.agents) {
      for (const part of [agent.name, agent.role, agent.model_tier, agent.tier_reason, agent.instructions]) {
        assert.ok(output.includes(part), `lacks ${part}`);
      }
    }
    assert.ok(output.includes('contradiction.node-version'));
    for (const note of suggestions.notes) assert.ok(output.includes(note));
  }
});

test('the text for people has no middle dot, exclamation mark or emoji', () => {
  const outputs = [renderReportText(report), renderAgentsText(suggestions), renderReportMarkdown(report), renderAgentsMarkdown(suggestions)];
  for (const output of outputs) {
    assert.doesNotMatch(output, /[·!]|\p{Extended_Pictographic}/u);
  }
});

test('a clean report renders without findings', () => {
  const clean = { project: 'none', summary: { documents: 1, missing: 0, stale: 0, contradictions: 0, verdict: 'No weak spots found.' }, findings: [] };
  assert.ok(renderReportText(clean).includes('No weak spots found.'));
  assert.ok(!renderReportText(clean).includes('Findings'));
  assert.ok(renderReportMarkdown(clean).includes('No weak spots found.'));
});
