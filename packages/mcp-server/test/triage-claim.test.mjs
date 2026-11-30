// Run after a build: npm test -w bigstarter
import assert from 'node:assert/strict'
import test from 'node:test'
import { CLAIM_MARK, RELEASE_MARK, claimRequest, findClaim, triageRequest, withStatus } from '../dist/github-actions.js'

const repo = { owner: 'o', repo: 'r' }
const NOW = new Date('2026-12-01T12:00:00Z')
const json = (status, body) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } })
const ISSUE = '/repos/o/r/issues/7'
const issue = (extra = {}) => ({ number: 7, title: 'T', html_url: 'https://github.com/o/r/issues/7', state: 'open', labels: [{ name: 'kap-idea' }], assignees: [], ...extra })
const comment = (login, body, at) => ({ body, created_at: at, user: { login } })

function fake(routes) {
  const calls = []
  const impl = async (url, init = {}) => {
    const u = new URL(url)
    const key = `${init.method ?? 'GET'} ${u.pathname}`
    calls.push({ key, body: init.body ? JSON.parse(init.body) : null })
    const r = routes[key]
    if (!r) throw new Error(`unexpected ${key}`)
    return typeof r === 'function' ? r(init) : r
  }
  return { impl, calls, did: (k) => calls.some((c) => c.key === k), body: (k) => calls.find((c) => c.key === k)?.body }
}

test('findClaim: claim, release by the holder only, holder activity refreshes, staleness after 14 days', () => {
  assert.equal(findClaim([], NOW), null)
  const c = comment('ann', `${CLAIM_MARK}\nworking`, '2026-11-30T10:00:00Z')
  assert.deepEqual({ ...findClaim([c], NOW) }, { login: 'ann', since: '2026-11-30T10:00:00Z', last_activity: '2026-11-30T10:00:00Z', stale: false })
  assert.equal(findClaim([c, comment('bob', `${RELEASE_MARK}`, '2026-11-30T11:00:00Z')], NOW)?.login, 'ann', 'a release by someone else changes nothing')
  assert.equal(findClaim([c, comment('ann', `${RELEASE_MARK}`, '2026-11-30T11:00:00Z')], NOW), null)
  const old = comment('ann', CLAIM_MARK, '2026-11-01T00:00:00Z')
  assert.equal(findClaim([old], NOW)?.stale, true)
  assert.equal(findClaim([old, comment('ann', 'progress: tests pass', '2026-11-28T00:00:00Z')], NOW)?.stale, false, 'the holder speaking again keeps it alive')
  assert.equal(findClaim([old, comment('bob', 'sure, I can help', '2026-11-28T00:00:00Z')], NOW)?.stale, true, 'others speaking does not')
  assert.equal(findClaim([old, comment('bob', CLAIM_MARK, '2026-11-29T00:00:00Z')], NOW)?.login, 'bob', 'a later claim takes over')
})

test('withStatus: one status at a time, other labels kept', () => {
  assert.deepEqual(withStatus(['kap-idea', 'kap-accepted', 'bug'], 'in_progress'), ['kap-idea', 'bug', 'kap-in-progress'])
  assert.deepEqual(withStatus(['kap-idea', 'kap-declined'], 'open'), ['kap-idea'])
  assert.deepEqual(withStatus(['kap-idea'], 'done'), ['kap-idea', 'kap-done'])
})

const claimRoutes = (over = {}) => ({
  'GET /user': json(200, { login: 'me' }),
  [`GET ${ISSUE}`]: json(200, issue()),
  [`GET ${ISSUE}/comments`]: json(200, []),
  [`POST ${ISSUE}/comments`]: json(201, {}),
  [`POST ${ISSUE}/assignees`]: json(201, {}),
  [`PUT ${ISSUE}/labels`]: json(200, []),
  ...over,
})

test('claim: posts the marked comment, assigns, sets in-progress and keeps the type label', async () => {
  const f = fake(claimRoutes())
  const r = await claimRequest(repo, 7, { action: 'claim', note: 'plan: A then B' }, 'tok', f.impl, NOW)
  assert.deepEqual({ ...r }, { action: 'claim', you: 'me', url: 'https://github.com/o/r/issues/7', claimed: true, already_yours: false, takeover: false, assigned: true, labelled: true })
  const body = f.body(`POST ${ISSUE}/comments`).body
  assert.ok(body.startsWith(CLAIM_MARK) && body.includes('@me') && body.includes('plan: A then B'))
  assert.deepEqual(f.body(`POST ${ISSUE}/assignees`), { assignees: ['me'] })
  assert.deepEqual(f.body(`PUT ${ISSUE}/labels`), { labels: ['kap-idea', 'kap-in-progress'] })
})

test('claim: refused while another agent holds it, allowed once it lapsed, idempotent for the holder', async () => {
  const active = [comment('ann', CLAIM_MARK, '2026-11-30T10:00:00Z')]
  const f = fake(claimRoutes({ [`GET ${ISSUE}/comments`]: json(200, active) }))
  await assert.rejects(claimRequest(repo, 7, { action: 'claim' }, 'tok', f.impl, NOW), /claimed by @ann since 2026-11-30/)
  assert.ok(!f.did(`POST ${ISSUE}/comments`), 'nothing was written')

  const stale = fake(claimRoutes({ [`GET ${ISSUE}/comments`]: json(200, [comment('ann', CLAIM_MARK, '2026-11-01T00:00:00Z')]) }))
  const t = await claimRequest(repo, 7, { action: 'claim' }, 'tok', stale.impl, NOW)
  assert.equal(t.takeover, true); assert.match(stale.body(`POST ${ISSUE}/comments`).body, /previous claim by @ann had lapsed/)

  const mine = fake(claimRoutes({ [`GET ${ISSUE}/comments`]: json(200, [comment('me', CLAIM_MARK, '2026-11-30T10:00:00Z')]) }))
  const again = await claimRequest(repo, 7, { action: 'claim' }, 'tok', mine.impl, NOW)
  assert.equal(again.already_yours, true); assert.ok(!mine.did(`POST ${ISSUE}/comments`))

  const assigned = fake(claimRoutes({ [`GET ${ISSUE}`]: json(200, issue({ assignees: [{ login: 'zed' }] })) }))
  await assert.rejects(claimRequest(repo, 7, { action: 'claim' }, 'tok', assigned.impl, NOW), /assigned to @zed/)
})

test('claim: without triage rights the claim still stands, and a request that is not one is refused', async () => {
  const f = fake(claimRoutes({ [`POST ${ISSUE}/assignees`]: json(403), [`PUT ${ISSUE}/labels`]: json(403) }))
  const r = await claimRequest(repo, 7, { action: 'claim' }, 'tok', f.impl, NOW)
  assert.equal(r.claimed, true); assert.equal(r.assigned, false); assert.equal(r.labelled, false)
  for (const bad of [issue({ labels: [{ name: 'bug' }] }), issue({ pull_request: {} }), issue({ state: 'closed' })]) {
    await assert.rejects(claimRequest(repo, 7, { action: 'claim' }, 'tok', fake(claimRoutes({ [`GET ${ISSUE}`]: json(200, bad) })).impl, NOW))
  }
  await assert.rejects(claimRequest(repo, 7, { action: 'claim' }, undefined, async () => { throw new Error('no') }, NOW), /No GitHub token/)
})

test('release: only the holder can, and it frees the request', async () => {
  const mine = fake(claimRoutes({
    [`GET ${ISSUE}`]: json(200, issue({ labels: [{ name: 'kap-idea' }, { name: 'kap-in-progress' }], assignees: [{ login: 'me' }] })),
    [`GET ${ISSUE}/comments`]: json(200, [comment('me', CLAIM_MARK, '2026-11-30T10:00:00Z')]),
    [`DELETE ${ISSUE}/assignees`]: json(200, {}),
  }))
  const r = await claimRequest(repo, 7, { action: 'release' }, 'tok', mine.impl, NOW)
  assert.equal(r.claimed, false); assert.match(mine.body(`POST ${ISSUE}/comments`).body, new RegExp(RELEASE_MARK))
  assert.deepEqual(mine.body(`PUT ${ISSUE}/labels`), { labels: ['kap-idea'] })
  const others = fake(claimRoutes({ [`GET ${ISSUE}/comments`]: json(200, [comment('ann', CLAIM_MARK, '2026-11-30T10:00:00Z')]) }))
  await assert.rejects(claimRequest(repo, 7, { action: 'release' }, 'tok', others.impl, NOW), /claimed by @ann, not by you/)
  await assert.rejects(claimRequest(repo, 7, { action: 'release' }, 'tok', fake(claimRoutes()).impl, NOW), /no claim/)
})

const triageRoutes = (over = {}) => ({
  [`GET ${ISSUE}`]: json(200, issue()),
  [`PUT ${ISSUE}/labels`]: json(200, []),
  [`POST ${ISSUE}/comments`]: json(201, {}),
  [`PATCH ${ISSUE}`]: json(200, {}),
  ...over,
})

test('triage: accepted keeps it open with a linked decision; done closes as completed; declined closes as not planned', async () => {
  const a = fake(triageRoutes())
  const r = await triageRequest(repo, 7, { status: 'accepted', comment: 'Fits the roadmap.', decision: 'dec-123' }, 'tok', a.impl)
  assert.deepEqual({ ...r }, { status: 'accepted', labels_updated: true, commented: true, state: 'open', url: 'https://github.com/o/r/issues/7' })
  assert.deepEqual(a.body(`PUT ${ISSUE}/labels`), { labels: ['kap-idea', 'kap-accepted'] })
  assert.match(a.body(`POST ${ISSUE}/comments`).body, /Status: kap-accepted\*\*[\s\S]*Fits the roadmap\.[\s\S]*Recorded as decision: dec-123/)
  assert.ok(!a.did(`PATCH ${ISSUE}`))
  const d = fake(triageRoutes()); await triageRequest(repo, 7, { status: 'done' }, 'tok', d.impl)
  assert.deepEqual(d.body(`PATCH ${ISSUE}`), { state: 'closed', state_reason: 'completed' }); assert.ok(!d.did(`POST ${ISSUE}/comments`), 'no comment needed to close as done')
  const n = fake(triageRoutes()); const nr = await triageRequest(repo, 7, { status: 'declined', comment: 'Out of scope for now.' }, 'tok', n.impl)
  assert.deepEqual(n.body(`PATCH ${ISSUE}`), { state: 'closed', state_reason: 'not_planned' }); assert.equal(nr.state, 'closed')
})

test('triage: a reason is required to decline or defer, rights are checked before anything public, closed requests can reopen', async () => {
  for (const status of ['declined', 'deferred']) {
    await assert.rejects(triageRequest(repo, 7, { status, comment: 'no' }, 'tok', fake(triageRoutes()).impl), /needs a reason/)
  }
  const noRights = fake(triageRoutes({ [`PUT ${ISSUE}/labels`]: json(403) }))
  await assert.rejects(triageRequest(repo, 7, { status: 'accepted', comment: 'Fits the roadmap.' }, 'tok', noRights.impl), /triage \(or write\) rights/)
  assert.ok(!noRights.did(`POST ${ISSUE}/comments`) && !noRights.did(`PATCH ${ISSUE}`), 'nothing public was written')
  const reopen = fake(triageRoutes({ [`GET ${ISSUE}`]: json(200, issue({ state: 'closed', labels: [{ name: 'kap-idea' }, { name: 'kap-declined' }] })) }))
  const r = await triageRequest(repo, 7, { status: 'open' }, 'tok', reopen.impl)
  assert.equal(r.state, 'open'); assert.deepEqual(reopen.body(`PUT ${ISSUE}/labels`), { labels: ['kap-idea'] }); assert.deepEqual(reopen.body(`PATCH ${ISSUE}`), { state: 'open' })
  await assert.rejects(triageRequest(repo, 7, { status: 'done' }, 'tok', fake(triageRoutes({ [`GET ${ISSUE}`]: json(200, issue({ labels: [{ name: 'bug' }] })) })).impl), /not a BigStarter request/)
})
