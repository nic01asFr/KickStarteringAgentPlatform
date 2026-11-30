#!/usr/bin/env node
/** bigstarter init — declare the current repository on BigStarter (idempotent). */

import { declareProject } from '../declare.js'

const result = declareProject({ cwd: process.cwd() })

for (const f of result.created) console.log('Created  ' + f)
for (const f of result.updated) console.log('Updated  ' + f)
for (const f of result.skipped) console.log('Exists   ' + f)

console.log('')
for (const step of result.next_steps) console.log('- ' + step)
console.log('')
console.log('Edit name, pitch and tags in .kap/kap.json, or let your agent do it: ask it to declare the project.')
console.log('Add the MCP server to your agent config (stdio, command: bigstarter mcp).')
