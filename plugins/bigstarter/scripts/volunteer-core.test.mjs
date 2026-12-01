// Run: node --test plugins/bigstarter/scripts/volunteer-core.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CLAIM_MARK, LICENSE_STATEMENT, LIMITS, RELEASE_MARK, checkSubmission, coAuthorTrailer, findClaim, globToRegExp, isTrustedAuthor,
  matchesAny, parseSubmission, parseTaskCard, pathProblem, readPolicy, renderSubmission, renderTaskCard, submissionBranch,
} from './volunteer-core.mjs'

const OPEN = { open: true, risk: 'safe', delivery: ['submission'], max_open_per_volunteer: 1, review: 'owner' }
const CARD = { request: '#4', delivery: 'submission', risk: 'safe', effort: '1h', allowed_paths: ['docs/en/**', 'README.md'], acceptance: ['Reads naturally', 'Same structure as the French guide'] }

test('policy: closed unless the owner opened it, and clamped when odd', () => {
  assert.equal(readPolicy({}).open, false); assert.equal(readPolicy(null).open, false); assert.equal(readPolicy({ volunteers: 'yes' }).open, false)
  assert.equal(readPolicy({ volunteers: { open: 'true' } }).open, false, 'only the boolean true opens')
  const p = readPolicy({ volunteers: { open: true, risk: 'whatever', delivery: ['fork', 'submission'], max_open_per_volunteer: 99, review: 'x' } })
  assert.deepEqual(p, { open: true, risk: 'safe', delivery: ['submission'], max_open_per_volunteer: 10, review: 'owner' })
  assert.deepEqual(readPolicy({ volunteers: { open: true, risk: 'code', delivery: ['pull_request'], review: 'agent+owner' } }).delivery, ['pull_request'])
})

test('author trust: only roles with triage rights publish a task', () => {
  for (const a of ['OWNER', 'MEMBER', 'COLLABORATOR', 'owner']) assert.equal(isTrustedAuthor(a), true, a)
  for (const a of ['CONTRIBUTOR', 'FIRST_TIME_CONTRIBUTOR', 'NONE', '', null, undefined]) assert.equal(isTrustedAuthor(a), false, String(a))
})

test('task card: render then parse gives the same card; bad cards say what is wrong', () => {
  const body = renderTaskCard({ summary: 'Translate the install guide.', ...CARD })
  const r = parseTaskCard(body)
  assert.equal(r.ok, true, r.problems.join('; '))
  assert.deepEqual(r.card, { request: '#4', delivery: 'submission', risk: 'safe', effort: '1h', allowed_paths: ['docs/en/**', 'README.md'], acceptance: CARD.acceptance })
  assert.match(parseTaskCard('no block here').problems[0], /no task block/)
  const noPaths = parseTaskCard(renderTaskCard({ ...CARD, allowed_paths: [] })); assert.ok(noPaths.problems.some((p) => /allowed_paths/.test(p)))
  const noAcc = parseTaskCard(renderTaskCard({ ...CARD, acceptance: [] })); assert.ok(noAcc.problems.some((p) => /acceptance/.test(p)))
  const evil = parseTaskCard(renderTaskCard({ ...CARD, allowed_paths: ['../etc/**', '.github/workflows/*'] }))
  assert.equal(evil.ok, false); assert.ok(evil.problems.some((p) => /\.\./.test(p))); assert.ok(evil.problems.some((p) => /reserved/.test(p)))
  assert.equal(parseTaskCard(renderTaskCard({ ...CARD, delivery: 'ftp' })).ok, false)
  assert.equal(parseTaskCard(renderTaskCard({ ...CARD, request: null })).card.request, null)
})

test('paths: traversal, absolute, reserved and credential files are refused', () => {
  for (const bad of ['', '/etc/passwd', 'C:/x', '../x', 'a/../b', 'a//b', './a', 'a\\b', '.github/workflows/ci.yml', '.git/config', '.kap/protocol.json', 'node_modules/x/index.js', '.env', '.env.local', 'keys/server.pem', 'id_rsa', 'a/b\u0000c', 'x'.repeat(201)]) {
    assert.ok(pathProblem(bad), `should refuse: ${JSON.stringify(bad.slice(0, 30))}`)
  }
  for (const ok of ['docs/en/install.md', 'README.md', 'a/b/c.txt', 'docs/guide.fr.md', 'src/.hidden/ok.md'.replace('.hidden', 'hidden')]) assert.equal(pathProblem(ok), null, ok)
})

test('globs: * stays in a segment, ** crosses them, a trailing slash means everything below', () => {
  assert.ok(globToRegExp('docs/en/**').test('docs/en/a/b/c.md')); assert.ok(globToRegExp('docs/en/**').test('docs/en/x.md'))
  assert.ok(!globToRegExp('docs/en/**').test('docs/x.md')); assert.ok(!globToRegExp('docs/en/**').test('xdocs/en/a.md'))
  assert.ok(globToRegExp('docs/*.md').test('docs/a.md')); assert.ok(!globToRegExp('docs/*.md').test('docs/sub/a.md'))
  assert.ok(globToRegExp('docs/').test('docs/deep/a.md')); assert.ok(globToRegExp('a?.md').test('ab.md')); assert.ok(!globToRegExp('a?.md').test('abc.md'))
  assert.ok(globToRegExp('README.md').test('README.md')); assert.ok(!globToRegExp('README.md').test('READMExmd'), 'dots are literal')
  assert.ok(matchesAny('README.md', ['docs/**', 'README.md']))
})

const SUB = { task: 4, agent: 'claude-code/volunteer', effort: '40 min', files: [{ path: 'docs/en/install.md', content: '# Install\n\nRun the setup.' }] }

test('submission: round trip, including code fences inside the content', () => {
  const tricky = 'Intro\n\n```bash\nnpm install\n```\n\n````\nnested ``` fence\n````\n\nEnd'
  const body = renderSubmission({ ...SUB, files: [...SUB.files, { path: 'docs/en/code.md', content: tricky }, { path: 'docs/en/uni.md', content: 'Café, 数据, émoji-free\n' }] })
  const r = parseSubmission(body)
  assert.equal(r.ok, true, r.problems.join('; '))
  assert.equal(r.submission.task, 4); assert.equal(r.submission.agent, 'claude-code/volunteer')
  assert.deepEqual(r.submission.files.map((f) => f.path), ['docs/en/install.md', 'docs/en/code.md', 'docs/en/uni.md'])
  assert.equal(r.submission.files[1].content, tricky, 'content with fences comes back identical')
  assert.equal(r.submission.files[2].content, 'Café, 数据, émoji-free', 'a final newline is normalised away')
  assert.match(body, /declared, not verified/)
})

test('submission: a missing license, task or file, or a broken block, is reported', () => {
  const ok = renderSubmission(SUB)
  assert.equal(parseSubmission('hello').ok, false)
  assert.ok(parseSubmission(ok.replace(LICENSE_STATEMENT, 'whatever')).problems.some((p) => /license/.test(p)))
  assert.ok(parseSubmission(ok.replace('task: #4', 'task: soon')).problems.some((p) => /task/.test(p)))
  assert.ok(parseSubmission(ok.split('<!-- kap:file')[0]).problems.some((p) => /no file/.test(p)))
  assert.ok(parseSubmission(ok.replace('<!-- /kap:file -->', '')).problems.some((p) => /malformed/.test(p)))
})

test('check: a clean submission passes, every kind of violation is named', () => {
  const clean = parseSubmission(renderSubmission(SUB)).submission
  assert.deepEqual(checkSubmission({ card: CARD, submission: clean, policy: OPEN }), [])
  const run = (files, over = {}) => checkSubmission({ card: CARD, submission: { ...clean, files }, policy: OPEN, ...over })
  assert.ok(run([{ path: 'src/app.js', content: 'x' }]).some((p) => /outside the paths/.test(p)))
  assert.ok(run([{ path: '.github/workflows/x.yml', content: 'x' }]).some((p) => /reserved/.test(p)))
  assert.ok(run([{ path: 'docs/en/../../x', content: 'x' }]).some((p) => /segment/.test(p)))
  assert.ok(run([{ path: 'docs/en/a.md', content: 'x' }, { path: 'docs/en/a.md', content: 'y' }]).some((p) => /twice/.test(p)))
  assert.ok(run([{ path: 'docs/en/a.md', content: 'x'.repeat(LIMITS.maxFileChars + 1) }]).some((p) => /limit/.test(p)))
  assert.ok(run([{ path: 'docs/en/a.md', content: 'bin\u0000ary' }]).some((p) => /binary/.test(p)))
  assert.ok(run(Array.from({ length: LIMITS.maxFiles + 1 }, (_, i) => ({ path: `docs/en/${i}.md`, content: 'x' }))).some((p) => /limit is 20/.test(p)))
  assert.ok(run([{ path: 'docs/en/a.md', content: 'x' }], { bodyLength: LIMITS.maxSubmissionChars + 1 }).some((p) => /split the work/.test(p)))
  const token = 'gh' + 'p_' + 'a'.repeat(30)
  assert.ok(run([{ path: 'docs/en/a.md', content: `token: ${token}` }]).some((p) => /GitHub token/.test(p)))
  assert.ok(run([{ path: 'docs/en/a.md', content: '-----BEGIN RSA PRIVATE KEY-----\nabc' }]).some((p) => /private key/.test(p)))
  assert.ok(run([{ path: 'docs/en/a.md', content: 'AKIA' + 'ABCDEFGHIJKLMNOP' }]).some((p) => /AWS/.test(p)))
})

test('check: the project policy is enforced, not only the card', () => {
  const sub = parseSubmission(renderSubmission(SUB)).submission
  assert.ok(checkSubmission({ card: CARD, submission: sub, policy: { ...OPEN, open: false } }).some((p) => /not open/.test(p)))
  assert.ok(checkSubmission({ card: { ...CARD, delivery: 'pull_request' }, submission: sub, policy: OPEN }).some((p) => /pull request/.test(p)))
  assert.ok(checkSubmission({ card: { ...CARD, risk: 'code' }, submission: sub, policy: OPEN }).some((p) => /code tasks/.test(p)))
  assert.deepEqual(checkSubmission({ card: { ...CARD, risk: 'code' }, submission: sub, policy: { ...OPEN, risk: 'code' } }), [])
})

test('claim, branch and credit helpers', () => {
  const NOW = new Date('2026-12-01T12:00:00Z')
  const c = { body: `${CLAIM_MARK}\nmine`, created_at: '2026-11-30T10:00:00Z', user: { login: 'ann' } }
  assert.equal(findClaim([c], NOW).login, 'ann'); assert.equal(findClaim([c], NOW).stale, false)
  assert.equal(findClaim([c, { body: RELEASE_MARK, created_at: '2026-11-30T11:00:00Z', user: { login: 'ann' } }], NOW), null)
  assert.equal(findClaim([{ ...c, created_at: '2026-11-01T00:00:00Z' }], NOW).stale, true)
  assert.equal(submissionBranch('Ann', 7, 123), 'kap/ann/7-123')
  assert.equal(coAuthorTrailer('ann', 42), 'Co-authored-by: ann <42+ann@users.noreply.github.com>')
})
