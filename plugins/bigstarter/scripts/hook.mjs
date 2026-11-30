#!/usr/bin/env node
// Claude Code hook entry for the BigStarter plugin.
//   node hook.mjs session-start | pre-tool-use | post-tool-use
// Reads the hook payload on stdin. Silent and exit 0 on anything unexpected:
// a hook must never get in the way of the session.

import { pathToFileURL } from 'node:url'
import { buildBrief, commandReminder, findProjectRoot, guardWrite, readProject } from './brief-core.mjs'

async function readStdin() {
  const chunks = []
  for await (const c of process.stdin) chunks.push(c)
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  } catch {
    return {}
  }
}

/** Pure decision: returns the hook output (string to print) or '' for nothing. */
export async function decide(event, payload, deps = {}) {
  const cwd = payload.cwd || process.cwd()
  const root = findProjectRoot(cwd)
  if (!root) return '' // not a declared project: stay out of the way

  if (event === 'session-start') {
    const brief = await (deps.buildBrief ?? buildBrief)(cwd)
    return brief ? brief.text : ''
  }

  if (event === 'pre-tool-use') {
    const file = payload.tool_input?.file_path ?? payload.tool_input?.notebook_path
    if (!file) return ''
    const reason = guardWrite(readProject(root).level, file, root)
    if (!reason) return ''
    return JSON.stringify({
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: reason },
    })
  }

  if (event === 'post-tool-use') {
    const command = payload.tool_input?.command
    const note = typeof command === 'string' ? commandReminder(command) : null
    if (!note) return ''
    return JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: note } })
  }

  return ''
}

async function main() {
  try {
    const out = await decide(process.argv[2] ?? '', await readStdin())
    if (out) process.stdout.write(out + '\n')
  } catch {
    /* fail open */
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
