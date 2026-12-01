// Run after a build: npm test -w bigstarter
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadVolunteerCore } from '../dist/assets.js'
import { checkReadiness, findProjects, nextTasks, openToVolunteers, publishTask, readRepoFile, submitWork, workflowYml } from '../dist/volunteer.js'

const repo = { owner: 'o', repo: 'r' }
const NOW = new Date('2026-12-01T12:00:00Z')
const json = (status, body) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } })
const b64 = (s) => Buffer.from(s).toString('base64')
process.env.BIGSTARTER_ASSETS = fileURLToPath(new URL('../dist', import.meta.url))
const core = await loadVolunteerCore()
assert.ok(core, 'the volunteer core must be bundled next to dist (npm run build)')

const OPEN_KAP = b64(JSON.stringify({ name: 'W', volunteers: { open: true, risk: 'safe', max_open_per_volunteer: 1 } }))
const CARD = core.renderTaskCard({ summary: 'Translate the guide.', request: '#4', delivery: 'submission', risk: 'safe', effort: '1h', allowed_paths: ['docs/en/**'], acceptance: ['Reads naturally'] })
const taskIssue = (n, over = {}) => ({ number: n, title: `Task ${n}`, html_url: `https://github.com/o/r/issues/${n}`, state: 'open', body: CARD, author_association: 'OWNER', labels: [{ name: 'kap-agent-ready' }], comments: 0, ...over })
const claim = (login, at = '2026-11-30T10:00:00Z') => ({ body: `${core.CLAIM_MARK}\nworking`, created_at: at, user: { login } })

function fake(routes) {
  const calls = []
  const impl = async (url, init = {}) => {
    const u = new URL(url)
    const key = `${init.method ?? 'GET'} ${u.pathname}`
    calls.push({ key, body: init.body ? JSON.parse(init.body) : null })
    const r = routes[key]
    if (!r) throw new Error(`unexpected ${key}`)
    return typeof r === 'function' ? r(init) : r.clone()
  }
  return { impl, calls, did: (k) => calls.some((c) => c.key === k), body: (k) => calls.find((c) => c.key === k)?.body }
}

const tmpProject = (kap = { name: 'W', pitch: 'p' }) => {
  const dir = mkdtempSync(join(tmpdir(), 'kap-vol-'))
  mkdirSync(join(dir, '.kap'))
  writeFileSync(join(dir, '.kap', 'kap.json'), JSON.stringify(kap, null, 2))
  return dir
}

test('the workflow runs from the default branch, only on submissions, with no secret beyond the repository token', () => {
  const y = workflowYml()
  assert.match(y, /issue_comment/); assert.match(y, /contains\(github\.event\.comment\.body, 'kap:submission'\)/)
  assert.match(y, /ref: \$\{\{ github\.event\.repository\.default_branch \}\}/); assert.match(y, /node \.github\/bigstarter\/integrate\.mjs/)
  assert.ok(!/pull_request_target/.test(y), 'never pull_request_target')
  assert.ok(!/github\.event\.comment\.body \}\}/.test(y.replace("contains(github.event.comment.body, 'kap:submission')", '')), 'the comment body is never interpolated outside the condition')
})

test('open to volunteers: writes policy and files, is idempotent, refuses an undeclared project', async () => {
  const dir = tmpProject()
  const first = await openToVolunteers({ cwd: dir })
  assert.equal(first.policy.open, true); assert.equal(first.policy.risk, 'safe')
  assert.deepEqual(first.created.sort(), ['.github/bigstarter/integrate.mjs', '.github/bigstarter/volunteer-core.mjs', '.github/workflows/bigstarter-volunteer.yml'])
  assert.equal(JSON.parse(readFileSync(join(dir, '.kap', 'kap.json'), 'utf8')).volunteers.open, true)
  assert.equal(JSON.parse(readFileSync(join(dir, '.kap', 'kap.json'), 'utf8')).name, 'W', 'other fields untouched')
  const again = await openToVolunteers({ cwd: dir })
  assert.deepEqual(again.created, []); assert.deepEqual(again.updated, [])
  const code = await openToVolunteers({ cwd: dir, risk: 'code', maxOpenPerVolunteer: 3 })
  assert.equal(code.policy.risk, 'code'); assert.equal(code.policy.max_open_per_volunteer, 3); assert.deepEqual(code.updated, ['.kap/kap.json'])
  await assert.rejects(openToVolunteers({ cwd: mkdtempSync(join(tmpdir(), 'kap-none-')) }), /Not a declared project/)
  assert.ok(existsSync(join(dir, '.github', 'bigstarter', 'integrate.mjs')))
})

test('the installed scripts are the ones tested: byte for byte', async () => {
  const dir = tmpProject()
  await openToVolunteers({ cwd: dir })
  const bundled = readFileSync(new URL('../dist/integrate.mjs', import.meta.url), 'utf8')
  assert.equal(readFileSync(join(dir, '.github', 'bigstarter', 'integrate.mjs'), 'utf8'), bundled)
})

test('publish task: needs maintainer rights, creates the labelled card, warns when the project is closed', async () => {
  const input = { title: 'Translate the guide', summary: 'Translate the install guide.', allowed_paths: ['docs/en/**'], acceptance: ['Reads naturally'] }
  const routes = (perms, kap) => ({
    'GET /repos/o/r': json(200, { permissions: perms }),
    'GET /repos/o/r/contents/.kap/kap.json': kap ? json(200, { content: kap }) : json(404),
    'POST /repos/o/r/issues': json(201, { number: 9, html_url: 'https://github.com/o/r/issues/9', labels: [{ name: 'kap-agent-ready' }] }),
  })
  const f = fake(routes({ push: true }, OPEN_KAP))
  const r = await publishTask(repo, { ...input, request: 4 }, 'tok', f.impl)
  assert.deepEqual({ ...r }, { number: 9, url: 'https://github.com/o/r/issues/9', labelled: true, policy_open: true, warnings: [] })
  const sent = f.body('POST /repos/o/r/issues')
  assert.deepEqual(sent.labels, ['kap-agent-ready']); assert.equal(core.parseTaskCard(sent.body).ok, true); assert.equal(core.parseTaskCard(sent.body).card.request, '#4')
  const closed = await publishTask(repo, input, 'tok', fake(routes({ triage: true }, null)).impl)
  assert.equal(closed.policy_open, false); assert.match(closed.warnings[0], /not open to volunteers/)
  const noRights = fake(routes({ push: false, triage: false }, OPEN_KAP))
  await assert.rejects(publishTask(repo, input, 'tok', noRights.impl), /no triage or write rights/); assert.ok(!noRights.did('POST /repos/o/r/issues'))
  await assert.rejects(publishTask(repo, { ...input, allowed_paths: ['.github/workflows/*'] }, 'tok', fake({}).impl), /invalid/)
  await assert.rejects(publishTask(repo, input, undefined, fake({}).impl), /No GitHub token/)
  const codeOnSafe = await publishTask(repo, { ...input, risk: 'code' }, 'tok', fake(routes({ push: true }, OPEN_KAP)).impl)
  assert.ok(codeOnSafe.warnings.some((w) => /safe/.test(w)))
})

test('readiness: every required piece is reported, with its fix', async () => {
  const ready = {
    'GET /repos/o/r': json(200, { default_branch: 'main', private: false, license: { spdx_id: 'MIT' } }),
    'GET /repos/o/r/contents/.kap/kap.json': json(200, { content: OPEN_KAP }),
    'GET /repos/o/r/contents/.github/workflows/bigstarter-volunteer.yml': json(200, {}),
    'GET /repos/o/r/contents/.github/bigstarter/integrate.mjs': json(200, {}),
    'GET /repos/o/r/contents/.github/bigstarter/volunteer-core.mjs': json(200, {}),
    'GET /repos/o/r/branches/main/protection': json(200, { required_pull_request_reviews: { required_approving_review_count: 1 } }),
    'GET /repos/o/r/actions/permissions/workflow': json(200, { can_approve_pull_request_reviews: true }),
    'GET /repos/o/r/issues': json(200, [{ number: 3 }]),
  }
  const ok = await checkReadiness(repo, 'tok', fake(ready).impl)
  assert.equal(ok.ready, true, JSON.stringify(ok.checks.filter((c) => !c.ok)))
  const bad = await checkReadiness(repo, 'tok', fake({ ...ready, 'GET /repos/o/r/contents/.github/workflows/bigstarter-volunteer.yml': json(404), 'GET /repos/o/r/branches/main/protection': json(404), 'GET /repos/o/r': json(200, { default_branch: 'main', private: true, license: null }) }).impl)
  assert.equal(bad.ready, false)
  const failed = bad.checks.filter((c) => !c.ok).map((c) => c.id).sort()
  assert.deepEqual(failed, ['license', 'public', 'review', 'workflow'])
  const noPr = await checkReadiness(repo, 'tok', fake({ ...ready, 'GET /repos/o/r/actions/permissions/workflow': json(200, { can_approve_pull_request_reviews: false }) }).impl)
  assert.equal(noPr.ready, false); assert.deepEqual(noPr.checks.filter((c) => !c.ok && c.required).map((c) => c.id), ['actions_pr'])
  assert.ok(bad.checks.every((c) => c.ok || c.fix.length > 0))
  const unreadable = await checkReadiness(repo, 'tok', fake({ ...ready, 'GET /repos/o/r/branches/main/protection': json(403) }).impl)
  assert.equal(unreadable.ready, true, 'an unreadable protection is a warning, not a blocker')
  assert.equal(unreadable.checks.find((c) => c.id === 'review').required, false)
})

test('find projects: only the ones open to volunteers, filtered by words', async () => {
  const index = { projects: [
    { id: 'a/one', name: 'One', pitch: 'maps', tags: ['gis'], page_url: 'p1', repo_url: 'r1', volunteers: { open: true, risk: 'safe', delivery: ['submission'] }, tasks: [{}, {}] },
    { id: 'a/two', name: 'Two', pitch: 'music', tags: [], page_url: 'p2', repo_url: 'r2', volunteers: null, tasks: [] },
  ] }
  const f = fake({ 'GET /idx.json': json(200, index) })
  const hits = await findProjects({ indexUrl: 'https://x.test/idx.json' }, f.impl)
  assert.deepEqual(hits.map((h) => [h.id, h.open_tasks]), [['a/one', 2]])
  assert.equal((await findProjects({ indexUrl: 'https://x.test/idx.json', all: true }, f.impl)).length, 2)
  assert.equal((await findProjects({ indexUrl: 'https://x.test/idx.json', query: 'GIS' }, f.impl)).length, 1)
  await assert.rejects(findProjects({ indexUrl: 'https://x.test/idx.json' }, fake({ 'GET /idx.json': json(500) }).impl), /Could not read/)
})

test('next task: maintainer cards only, valid, not held by someone else', async () => {
  const issues = [
    taskIssue(1),
    taskIssue(2, { author_association: 'CONTRIBUTOR' }),
    taskIssue(3, { body: 'no block' }),
    taskIssue(4, { comments: 1 }),
    taskIssue(5, { comments: 1 }),
    taskIssue(6, { body: core.renderTaskCard({ summary: 's', request: null, delivery: 'submission', risk: 'code', effort: '1h', allowed_paths: ['src/**'], acceptance: ['works'] }) }),
    taskIssue(7, { pull_request: {} }),
  ]
  const f = fake({
    'GET /repos/o/r/contents/.kap/kap.json': json(200, { content: OPEN_KAP }),
    'GET /repos/o/r/issues': json(200, issues),
    'GET /repos/o/r/issues/4/comments': json(200, [claim('bob')]),
    'GET /repos/o/r/issues/5/comments': json(200, [claim('bob', '2026-11-01T00:00:00Z')]),
  })
  const r = await nextTasks(repo, undefined, f.impl, NOW)
  assert.equal(r.policy_open, true)
  assert.deepEqual(r.tasks.map((t) => [t.issue, t.claimed_by, t.claim_stale]), [[1, null, false], [5, 'bob', true]])
  assert.equal(r.tasks[0].card.acceptance[0], 'Reads naturally')
  const why = r.skipped.join('\n')
  assert.match(why, /#2: not published by a maintainer/); assert.match(why, /#3: invalid card/); assert.match(why, /#4: claimed by @bob/); assert.match(why, /#6: code task/)
})

test('read file: text only, bounded, credential paths refused, flagged as untrusted', async () => {
  const f = fake({
    'GET /repos/o/r/contents/docs/a.md': json(200, { type: 'file', size: 5, content: b64('hello') }),
    'GET /repos/o/r/contents/docs/big.md': json(200, { type: 'file', size: 999999, content: b64('x') }),
    'GET /repos/o/r/contents/docs/bin.dat': json(200, { type: 'file', size: 3, content: b64('a\u0000b') }),
    'GET /repos/o/r/contents/docs': json(200, [{ name: 'a.md' }]),
  })
  const r = await readRepoFile(repo, 'docs/a.md', undefined, undefined, f.impl)
  assert.equal(r.content, 'hello'); assert.equal(r.untrusted, true); assert.match(r.notice, /data/)
  await assert.rejects(readRepoFile(repo, 'docs/big.md', undefined, undefined, f.impl), /limit/)
  await assert.rejects(readRepoFile(repo, 'docs/bin.dat', undefined, undefined, f.impl), /binary/)
  await assert.rejects(readRepoFile(repo, 'docs', undefined, undefined, f.impl), /not a file/)
  for (const p of ['.env', '../x', '.github/workflows/ci.yml', 'keys/a.pem']) await assert.rejects(readRepoFile(repo, p, undefined, undefined, f.impl), /Refused/, p)
})

test('submit work: needs the claim, checks locally, posts the submission, never posts a refusable one', async () => {
  const files = [{ path: 'docs/en/install.md', content: '# Install' }]
  const base = (comments, over = {}) => ({
    'GET /user': json(200, { login: 'ann' }),
    'GET /repos/o/r/issues/7': json(200, taskIssue(7, over)),
    'GET /repos/o/r/issues/7/comments': json(200, comments),
    'GET /repos/o/r/contents/.kap/kap.json': json(200, { content: OPEN_KAP }),
    'POST /repos/o/r/issues/7/comments': json(201, { html_url: 'https://github.com/o/r/issues/7#issuecomment-1' }),
  })
  const f = fake(base([claim('ann')]))
  const r = await submitWork(repo, 7, { files, agent: 'claude-code', effort: '30 min' }, 'tok', f.impl, NOW)
  assert.equal(r.task, 7); assert.deepEqual(r.files, ['docs/en/install.md'])
  const posted = f.body('POST /repos/o/r/issues/7/comments').body
  const parsed = core.parseSubmission(posted)
  assert.equal(parsed.ok, true, parsed.problems.join('; ')); assert.equal(parsed.submission.task, 7); assert.equal(parsed.submission.files[0].content, '# Install')

  const refuse = async (routes, input, re) => {
    const g = fake(routes)
    await assert.rejects(submitWork(repo, 7, input, 'tok', g.impl, NOW), re)
    assert.ok(!g.did('POST /repos/o/r/issues/7/comments'), 'nothing posted')
  }
  const inp = { files, agent: 'a', effort: 'e' }
  await refuse(base([]), inp, /Claim the task first/)
  await refuse(base([claim('bob')]), inp, /claimed by @bob/)
  await refuse(base([claim('ann', '2026-11-01T00:00:00Z')]), inp, /lapsed/)
  await refuse(base([claim('ann')], { author_association: 'NONE' }), inp, /not published by a maintainer/)
  await refuse(base([claim('ann')], { state: 'closed' }), inp, /closed/)
  await refuse(base([claim('ann')]), { ...inp, files: [{ path: 'src/app.js', content: 'x' }] }, /would refuse[\s\S]*outside the paths/)
  await refuse(base([claim('ann')]), { ...inp, files: [{ path: 'docs/en/a.md', content: 'gh' + 'p_' + 'x'.repeat(30) }] }, /GitHub token/)
  await assert.rejects(submitWork(repo, 7, inp, undefined, fake({}).impl, NOW), /No GitHub token/)
})
