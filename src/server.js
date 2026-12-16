import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { findWeakSpots, suggestAgents } from './core/index.js';
import { analysisOptions, resolveInput } from './analyze.js';
import { renderAgentsMarkdown, renderReportMarkdown } from './render.js';

const WHEN = 'Call it before planning a milestone, and again after the documents change.';

const inputSchema = {
  documents: z
    .array(
      z.object({
        path: z.string().describe('Path relative to the project root, with forward slashes, for example docs/setup.md.'),
        text: z.string().describe('The full text of the document.'),
        updated: z.string().optional().describe('The date the document was last updated, as YYYY-MM-DD, when its text has none.'),
      }),
    )
    .optional()
    .describe('The documents to check. Wins over root when both are given.'),
  root: z.string().optional().describe('A folder to read the documents from. Used only when documents is not given.'),
  project: z.string().optional().describe('The project name for the report. Defaults to the name of the root folder.'),
  stale_after_days: z.number().optional().describe('Days after which a dated document counts as stale. Defaults to 180.'),
};

const TOOLS = [
  {
    name: 'find_weak_spots',
    description:
      'Finds what the documents of a project are missing, what is stale and what contradicts itself. ' +
      'Every finding has evidence, a one-sentence fix and who can fix it. ' +
      `Give documents, or root when you can read the folder. ${WHEN}`,
    run: (documents, options) => findWeakSpots(documents, options),
    markdown: renderReportMarkdown,
  },
  {
    name: 'suggest_agents',
    description:
      'Suggests which builder agents the project needs, each with its instructions, a model tier and the findings it must wait for. ' +
      `Give documents, or root when you can read the folder. ${WHEN}`,
    run: (documents, options) => suggestAgents(documents, options),
    markdown: renderAgentsMarkdown,
  },
];

export function createServer({ now = () => new Date() } = {}) {
  const server = new McpServer({ name: 'achilles-heel', version: '0.1.0' });
  for (const tool of TOOLS) {
    server.registerTool(tool.name, { description: tool.description, inputSchema }, async (input) => {
      try {
        const resolved = await resolveInput(input);
        const result = tool.run(resolved.documents, analysisOptions(resolved, now()));
        return {
          content: [
            { type: 'text', text: tool.markdown(result) },
            { type: 'text', text: JSON.stringify(result, null, 2) },
          ],
          structuredContent: result,
        };
      } catch (error) {
        return { content: [{ type: 'text', text: error.message }], isError: true };
      }
    });
  }
  return server;
}

// Stdout carries only protocol messages here; anything else goes to stderr.
export async function startServer() {
  await createServer().connect(new StdioServerTransport());
  console.error('Achilles Heel MCP server is running on stdio.');
}
