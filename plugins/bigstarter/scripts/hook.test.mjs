// Run: node --test plugins/bigstarter/scripts/hook.test.mjs
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { commandReminder, fetchEscalations, fetchFeedback, statusOf, findProjectRoot, guardWrite, rankIssues, readProject, renderBrief } from './brief-core.mjs'
import { decide } from './hook.mjs'

function project(level = 1, extra = {}) {
  const root = mkdtempSync(join(tmpdir(), 'bs-'))
  mkdirSync(join(root, '.kap', 'updates'), { recursive: true })
  mkdirSync(join(root, '.kap', 'decisions'), { recursive: true })
  writeFileSync(join(root, '.kap', 'kap.json'), JSON.stringify({ name: 'P', pitch: 'pitch', owner: 'o', repo: 'r', autonomy_level: level, ...extra }))
  return root
}
const issue = (n, labels, plus, date, extra = {}) => ({ number: n, title: 'T' + n, html_url: 'u' + n, created_at: date, state: 'open', labels: labels.map((name) => ({ name })), reactions: { '+1': plus }, ...extra })

test('rankIssues: votes then age; ignores PRs, closed, unlabelled, duplicates', () => {
  const r = rankIssues([
    issue(1, ['kap-idea'], 2, '2026-01-02'),
    issue(2, ['kap-signal'], 5, '2026-01-03'),
    issue(3, ['kap-choice'], 2, '2026-01-01'),
    issue(4, ['bug'], 9, '2026-01-01'),
    issue(5, ['kap-idea'], 9, '2026-01-01', { pull_request: {} }),
    issue(6, ['kap-idea'], 9, '2026-01-01', { state: 'closed' }),
    issue(2, ['kap-signal'], 5, '2026-01-03'),
  ])
  assert.deepEqual(r.map((i) => i.title), ['T2', 'T3', 'T1'])
})

test('fetchFeedback: expired token retries anonymously; errors are returned, not thrown', async () => {
  const calls = []
  const ok = async (url, init) => {
    calls.push(Boolean(init.headers.Authorization))
    return init.headers.Authorization ? { ok: false, status: 401 } : { ok: true, status: 200, json: async () => [issue(1, ['kap-idea'], 1, 'd')] }
  }
  const r = await fetchFeedback({ owner: 'o', repo: 'r' }, { token: 'expired', fetchImpl: ok })
  assert.equal(r.items.length, 1)
  assert.ok(calls.includes(true) && calls.includes(false))
  const bad = await fetchFeedback({ owner: 'o', repo: 'r' }, { fetchImpl: async () => { throw new Error('boom') } })
  assert.deepEqual(bad, { items: [], error: 'boom' })
  assert.equal((await fetchFeedback(null)).error, 'no repository')
})

test('guardWrite: level 0 asks for everything outside .kap, level 1 only for sensitive areas', () => {
  const root = project(1)
  assert.match(guardWrite(1, join(root, 'src', 'auth', 'login.ts'), root), /autonomy level 1/)
  assert.match(guardWrite(1, join(root, 'db', 'migrations', '001.sql'), root), /migrations/)
  assert.match(guardWrite(1, join(root, 'src', 'payments.ts'), root), /payments/)
  assert.equal(guardWrite(1, join(root, 'src', 'app.ts'), root), null)
  assert.equal(guardWrite(1, join(root, 'src', 'author.ts'), root), null, 'author is not auth')
  assert.equal(guardWrite(2, join(root, 'src', 'auth', 'login.ts'), root), null)
  assert.match(guardWrite(0, join(root, 'src', 'app.ts'), root), /level 0/)
  assert.equal(guardWrite(0, join(root, '.kap', 'decisions', 'd.md'), root), null)
})

test('commandReminder: commit and push, nothing else', () => {
  assert.match(commandReminder('git commit -m "x"'), /kap_report_event/)
  assert.match(commandReminder('git -c user.name=a commit -m x'), /Commit done/)
  assert.match(commandReminder('git push origin main'), /reporter workflow/)
  assert.equal(commandReminder('ls -la'), null)
  assert.equal(commandReminder('git status'), null)
})

test('readProject and renderBrief: level, plural, and unavailable feedback', () => {
  const root = project(2)
  writeFileSync(join(root, '.kap', 'updates', '2026-11-29-a.md'), '---\ntitle: "First"\ndate: "2026-11-29T10:00:00Z"\n---\nbody')
  writeFileSync(join(root, '.kap', 'decisions', 'd1.md'), '---\ntitle: Use files\ndomain: architecture\nrationale: >-\n  x\n---\nb')
  const p = readProject(root)
  assert.equal(p.level, 2)
  assert.deepEqual(p.updates, [{ date: '2026-11-29', title: 'First' }])
  const text = renderBrief(p, { items: [{ type: 'kap-idea', title: 'A', votes: 1, url: 'u' }, { type: 'kap-idea', title: 'B', votes: 2, url: 'v' }] })
  assert.match(text, /\(1 vote\)/); assert.match(text, /\(2 votes\)/); assert.match(text, /Autonomy level 2/)
  assert.match(renderBrief(p, { items: [], error: 'GitHub 500' }), /unavailable \(GitHub 500\)/)
  assert.equal(readProject(project(7)).level, 1, 'invalid level falls back to 1')
})

test('findProjectRoot: walks up, stays out of undeclared directories', () => {
  const root = project()
  const deep = join(root, 'a', 'b'); mkdirSync(deep, { recursive: true })
  assert.equal(findProjectRoot(deep), root)
  assert.equal(findProjectRoot(mkdtempSync(join(tmpdir(), 'plain-'))), null)
})

test('hook decide: shapes match the Claude Code hook contract, fail open elsewhere', async () => {
  const root = project(1)
  const brief = await decide('session-start', { cwd: root }, { buildBrief: async () => ({ text: 'BRIEF' }) })
  assert.equal(brief, 'BRIEF')
  const pre = JSON.parse(await decide('pre-tool-use', { cwd: root, tool_input: { file_path: join(root, 'src', 'auth', 'x.ts') } }))
  assert.equal(pre.hookSpecificOutput.hookEventName, 'PreToolUse'); assert.equal(pre.hookSpecificOutput.permissionDecision, 'ask')
  assert.equal(await decide('pre-tool-use', { cwd: root, tool_input: { file_path: join(root, 'src', 'app.ts') } }), '')
  const post = JSON.parse(await decide('post-tool-use', { cwd: root, tool_input: { command: 'git commit -m x' } }))
  assert.equal(post.hookSpecificOutput.hookEventName, 'PostToolUse'); assert.ok(post.hookSpecificOutput.additionalContext)
  assert.equal(await decide('post-tool-use', { cwd: root, tool_input: { command: 'ls' } }), '')
  assert.equal(await decide('session-start', { cwd: mkdtempSync(join(tmpdir(), 'plain-')) }), '', 'undeclared project: silent')
  assert.equal(await decide('unknown-event', { cwd: root }), '')
  assert.equal(await decide('pre-tool-use', { cwd: root, tool_input: {} }), '')
})

test('statuses and claims: read from labels and assignees, shown in the brief, with a pointer to kap_claim', () => {
  assert.equal(statusOf(['kap-idea']), 'open')
  assert.equal(statusOf(['kap-idea', 'kap-accepted']), 'accepted')
  assert.equal(statusOf(['kap-idea', 'kap-accepted', 'kap-in-progress']), 'in_progress', 'the most active status wins')
  const ranked = rankIssues([
    issue(1, ['kap-idea', 'kap-in-progress'], 3, '2026-01-01', { assignees: [{ login: 'ann' }] }),
    issue(2, ['kap-signal'], 1, '2026-01-02'),
  ])
  assert.deepEqual(ranked.map((r) => [r.status, r.assignees]), [['in_progress', ['ann']], ['open', []]])
  const text = renderBrief(readProject(project(1)), { items: ranked })
  assert.match(text, /\[kap-idea, in progress, by @ann\] T1 \(3 votes\)/)
  assert.match(text, /\[kap-signal\] T2 \(1 vote\)/)
  assert.match(text, /kap_claim/)
})

test('escalations: open ones are read and shown in the brief; none, or a failure, shows nothing', async () => {
  const list = [
    { title: 'Escalation (high): Switch to Redis?', html_url: 'https://github.com/o/r/issues/12', comments: 0, created_at: 'd' },
    { title: 'Escalation (low): Rename the module', html_url: 'https://github.com/o/r/issues/13', comments: 2, created_at: 'd', },
    { title: 'a pull request', html_url: 'p', comments: 0, created_at: 'd', pull_request: {} },
  ]
  const calls = []
  const ok = async (url, init) => { calls.push({ url, auth: Boolean(init.headers.Authorization) }); return { ok: true, status: 200, json: async () => list } }
  const esc = await fetchEscalations({ owner: 'o', repo: 'r' }, { token: 't', fetchImpl: ok })
  assert.equal(esc.length, 2); assert.match(calls[0].url, /labels=kap-escalation&state=open/)
  const text = renderBrief(readProject(project(1)), { items: [], escalations: esc })
  assert.match(text, /## Your escalations waiting for the owner/)
  assert.match(text, /Switch to Redis\? \(no answer yet\) https:\/\/github.com\/o\/r\/issues\/12/)
  assert.match(text, /Rename the module \(2 replies: read it\)/)
  assert.match(text, /do not do the reserved thing until the owner has answered/)
  assert.ok(!renderBrief(readProject(project(1)), { items: [], escalations: [] }).includes('escalations waiting'))
  assert.deepEqual(await fetchEscalations({ owner: 'o', repo: 'r' }, { fetchImpl: async () => { throw new Error('boom') } }), [])
  assert.deepEqual(await fetchEscalations(null), [])
  const expired = async (u, init) => (init.headers.Authorization ? { ok: false, status: 401 } : { ok: true, status: 200, json: async () => list })
  assert.equal((await fetchEscalations({ owner: 'o', repo: 'r' }, { token: 'bad', fetchImpl: expired })).length, 2, 'an expired token falls back to anonymous')
})
