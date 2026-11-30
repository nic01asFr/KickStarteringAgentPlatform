// Run after a build: npm test -w bigstarter
import assert from 'node:assert/strict'
import test from 'node:test'
import { ActionError, parseRepo, proposeRequest, voteOnRequest } from '../dist/github-actions.js'

const repo = { owner: 'o', repo: 'r' }
const json = (status, body) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } })
const issue = (extra = {}) => ({ number: 7, title: 'T', html_url: 'https://github.com/o/r/issues/7', state: 'open', labels: [{ name: 'kap-idea' }], reactions: { '+1': 2 }, ...extra })

/** A fake GitHub: routes by method and path, records the calls. */
function fake(routes) {
  const calls = []
  const impl = async (url, init = {}) => {
    const key = `${init.method ?? 'GET'} ${new URL(url).pathname}`
    calls.push({ key, init })
    const r = routes[key]
    if (!r) throw new Error(`unexpected ${key}`)
    return typeof r === 'function' ? r(init) : r
  }
  return { impl, calls }
}

test('parseRepo accepts owner/repo and rejects anything else', () => {
  assert.deepEqual(parseRepo(' a-b/c.d_e '), { owner: 'a-b', repo: 'c.d_e' })
  for (const bad of ['', 'x', 'a/b/c', 'a b/c', '../x', 'a/..', 'a/.', '.a/b', 'a_b/c']) assert.throws(() => parseRepo(bad), ActionError, bad)
  assert.deepEqual(parseRepo('acme/.github'), { owner: 'acme', repo: '.github' })
})

test('vote: first vote adds one, a repeat is reported, and the token is sent as Bearer', async () => {
  const f = fake({ 'GET /repos/o/r/issues/7': json(200, issue()), 'POST /repos/o/r/issues/7/reactions': json(201, { id: 1 }) })
  const a = await voteOnRequest(repo, 7, 'tok', f.impl)
  assert.deepEqual({ ...a }, { voted: true, already_voted: false, votes_now: 3, type: 'kap-idea', title: 'T', url: 'https://github.com/o/r/issues/7' })
  assert.equal(f.calls[0].init.headers.Authorization, 'Bearer tok')
  assert.equal(JSON.parse(f.calls[1].init.body).content, '+1')
  const again = fake({ 'GET /repos/o/r/issues/7': json(200, issue()), 'POST /repos/o/r/issues/7/reactions': json(200, { id: 1 }) })
  const b = await voteOnRequest(repo, 7, 'tok', again.impl)
  assert.equal(b.already_voted, true); assert.equal(b.votes_now, 2)
})

test('vote: refuses what is not a community request, before reacting', async () => {
  const cases = [
    [issue({ labels: [{ name: 'bug' }] }), /not a BigStarter request/],
    [issue({ pull_request: {} }), /pull request/],
    [issue({ state: 'closed' }), /closed/],
  ]
  for (const [body, re] of cases) {
    const f = fake({ 'GET /repos/o/r/issues/7': json(200, body) })
    await assert.rejects(voteOnRequest(repo, 7, 'tok', f.impl), re)
    assert.ok(!f.calls.some((c) => c.key.startsWith('POST')), 'no reaction was posted')
  }
})

test('vote: no token, and GitHub errors are explained', async () => {
  await assert.rejects(voteOnRequest(repo, 7, undefined, async () => { throw new Error('must not be called') }), /No GitHub token/)
  for (const [status, re] of [[401, /rejected the token/], [403, /refused/], [404, /Not found/]]) {
    const f = fake({ 'GET /repos/o/r/issues/7': json(status) })
    await assert.rejects(voteOnRequest(repo, 7, 'tok', f.impl), re)
  }
})

test('propose: creates the labelled issue; says so when the label could not be applied', async () => {
  const ok = fake({ 'POST /repos/o/r/issues': (init) => json(201, { number: 9, html_url: 'https://github.com/o/r/issues/9', labels: JSON.parse(init.body).labels.map((name) => ({ name })) }) })
  const r = await proposeRequest(repo, { type: 'kap-signal', title: 'Title here', body: 'Body text here' }, 'tok', ok.impl)
  assert.deepEqual({ ...r }, { url: 'https://github.com/o/r/issues/9', number: 9, type: 'kap-signal', label_applied: true, note: null })
  const sent = JSON.parse(ok.calls[0].init.body); assert.deepEqual(sent.labels, ['kap-signal'])
  const nolabel = fake({ 'POST /repos/o/r/issues': json(201, { number: 10, html_url: 'u', labels: [] }) })
  const n = await proposeRequest(repo, { type: 'kap-idea', title: 'Title here', body: 'Body text here' }, 'tok', nolabel.impl)
  assert.equal(n.label_applied, false); assert.match(n.note, /triage rights/)
  await assert.rejects(proposeRequest(repo, { type: 'kap-idea', title: 'Title here', body: 'Body text here' }, 'tok', fake({ 'POST /repos/o/r/issues': json(410) }).impl), /disabled/)
  await assert.rejects(proposeRequest(repo, { type: 'kap-idea', title: 'Title here', body: 'Body text here' }, undefined, async () => { throw new Error('no') }), /No GitHub token/)
})
