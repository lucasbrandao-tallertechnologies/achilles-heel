#!/usr/bin/env node
// No arguments: the MCP server on stdio. Otherwise the command line.
const args = process.argv.slice(2);

if (args.length === 0) {
  const { startServer } = await import('../src/server.js');
  await startServer();
} else {
  const { main } = await import('../src/cli.js');
  process.exitCode = await main(args, { stdout: process.stdout, stderr: process.stderr, env: process.env });
}
