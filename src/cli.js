import { fileURLToPath } from 'node:url';
import { findWeakSpots, suggestAgents } from './core/index.js';
import { analysisOptions, resolveInput } from './analyze.js';
import { renderAgentsText, renderReportText } from './render.js';

const SAMPLE = fileURLToPath(new URL('../examples/olive-grove', import.meta.url));

export const USAGE = `Usage: achilles-heel [command] [flags]

Commands:
  demo             Check the sample project that ships with the tool.
  scan <folder>    Check the documents in a folder. Changes nothing.

With no command, the MCP server starts on stdio.

Flags:
  --json           Print the report and the suggested agents as one JSON object.
  --strict         Exit 1 when a finding has high severity. Otherwise exit 0.
  --help, -h       Print this text.

Exit codes: 0 done, 1 high-severity finding with --strict, 2 usage error.
`;

class UsageError extends Error {}

function parse(argv) {
  const flags = new Set();
  const words = [];
  for (const arg of argv) {
    if (arg === '-h') flags.add('--help');
    else if (['--json', '--strict', '--help'].includes(arg)) flags.add(arg);
    else if (arg.startsWith('-')) throw new UsageError(`Unknown flag: ${arg}`);
    else words.push(arg);
  }
  if (flags.has('--help')) return { help: true };
  const [command, folder, ...extra] = words;
  if (command === 'demo' && folder === undefined) return { flags, input: { root: SAMPLE, project: 'olive-grove' } };
  if (command === 'scan' && folder !== undefined && extra.length === 0) return { flags, input: { root: folder } };
  if (command === 'scan') throw new UsageError('scan needs exactly one folder.');
  throw new UsageError(command === undefined ? 'No command given.' : `Unknown command: ${words.join(' ')}`);
}

// Runs one command and returns the exit code. `io` is { stdout, stderr, env, now }.
export async function main(argv, io) {
  const { stdout, stderr, env, now = () => new Date() } = io;
  try {
    const { help, flags, input } = parse(argv);
    if (help) {
      stdout.write(USAGE);
      return 0;
    }
    const resolved = await resolveInput(input).catch((error) => {
      throw new UsageError(`Cannot read ${input.root}: ${error.message}`);
    });
    const options = analysisOptions(resolved, now());
    const report = findWeakSpots(resolved.documents, options);
    const suggestions = suggestAgents(resolved.documents, options);
    if (flags.has('--json')) {
      const { project: _, ...rest } = suggestions;
      stdout.write(JSON.stringify({ ...report, ...rest }, null, 2) + '\n');
    } else {
      const color = Boolean(stdout.isTTY) && !env.NO_COLOR;
      stdout.write(`${renderReportText(report, { color })}\n${renderAgentsText(suggestions, { color })}`);
    }
    return flags.has('--strict') && report.findings.some((finding) => finding.severity === 'high') ? 1 : 0;
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    stderr.write(`${error.message}\n\n${USAGE}`);
    return 2;
  }
}
