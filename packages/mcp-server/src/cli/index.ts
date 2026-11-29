#!/usr/bin/env node
/**
 * bigstarter — command router.
 *
 *   bigstarter init      create .kap/ and the reporter workflow
 *   bigstarter report    publish an update from git history
 *   bigstarter mcp       start the MCP server on stdio
 *   bigstarter help
 *
 * An unknown command is an error: it must never fall through to `init`,
 * which would silently do the wrong thing in CI.
 */

const USAGE = `Usage: bigstarter <command>

Commands:
  init      Create .kap/ and the BigStarter reporter workflow
  report    Publish a project update built from git history
            (--dry-run prints it, --no-commit skips the git push)
  mcp       Start the MCP server on stdio
  help      Show this message
`

const [command] = process.argv.slice(2)

switch (command) {
  case 'init':
    await import('./init.js')
    break
  case 'report':
    await import('./report.js')
    break
  case 'mcp':
    await import('../index.js')
    break
  case undefined:
  case 'help':
  case '--help':
  case '-h':
    process.stdout.write(USAGE)
    break
  default:
    process.stderr.write(`bigstarter: unknown command "${command}"\n\n${USAGE}`)
    process.exit(2)
}
