// Pre-publish gate: install the packed tarball exactly as a user would, then
// start it. Catches what a source build cannot: files missing from the
// tarball (skills, brief module), a broken bin, a server that does not start.
//
//   node scripts/smoke-packed.mjs path/to/bigstarter-x.y.z.tgz
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const tarball = resolve(process.argv[2] ?? '')
assert.ok(existsSync(tarball), `tarball not found: ${tarball}`)
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' })

const work = mkdtempSync(join(tmpdir(), 'bigstarter-smoke-'))
writeFileSync(join(work, 'package.json'), '{"name":"smoke","version":"0.0.0","private":true}')
run(npm, ['install', tarball, '--no-audit', '--no-fund'], work)
const pkgDir = join(work, 'node_modules', 'bigstarter')
const bin = (name) => join(work, 'node_modules', '.bin', name + (process.platform === 'win32' ? '.cmd' : ''))
console.log('installed', JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).version)

// 1. the router: help works, an unknown command fails instead of running init
assert.match(run(bin('bigstarter'), ['help'], work), /Usage: bigstarter/)
let failed = false
try { run(bin('bigstarter'), ['reprot'], work) } catch { failed = true }
assert.ok(failed, 'unknown command must exit non-zero')
console.log('router ok')

// 2. init in a fresh git repository
const repo = join(work, 'repo'); mkdirSync(repo)
run('git', ['init', '-q'], repo); run('git', ['remote', 'add', 'origin', 'https://github.com/acme/widget.git'], repo)
run(bin('bigstarter'), ['init'], repo)
const kap = JSON.parse(readFileSync(join(repo, '.kap', 'kap.json'), 'utf8'))
assert.equal(kap.owner, 'acme'); assert.ok(existsSync(join(repo, 'AGENTS.md')))
console.log('init ok')

// 3. the MCP server over stdio, using the SDK installed with the package
const req = createRequire(join(work, 'x.js'))
const { Client } = await import(pathToFileURL(req.resolve('@modelcontextprotocol/sdk/client/index.js')).href)
const { StdioClientTransport } = await import(pathToFileURL(req.resolve('@modelcontextprotocol/sdk/client/stdio.js')).href)
const transport = new StdioClientTransport({
  command: process.execPath, args: [join(pkgDir, 'dist', 'index.js')], cwd: repo,
  env: { ...process.env, KAP_API_URL: 'local', KAP_DATA_DIR: join(repo, '.kap'), GITHUB_TOKEN: '' }, stderr: 'ignore',
})
const client = new Client({ name: 'smoke', version: '0' })
await client.connect(transport)
const tools = (await client.listTools()).tools.map((t) => t.name)
for (const t of ['kap_session_brief', 'kap_declare_project', 'kap_fetch_feedback', 'kap_pkg_write']) assert.ok(tools.includes(t), `missing tool ${t}`)
const uris = (await client.listResources()).resources.map((r) => r.uri)
assert.ok(uris.includes('skill://bigstarter-operate/SKILL.md'), 'skills missing from the tarball')
assert.ok(uris.includes('skill://bigstarter-declare/SKILL.md'))
const brief = (await client.callTool({ name: 'kap_session_brief', arguments: {} })).content[0].text
assert.match(brief, /# BigStarter:/)
await client.close()
console.log('mcp ok:', tools.length, 'tools,', uris.length, 'resources')
console.log('PACKED PACKAGE OK')
