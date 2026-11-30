// Run after a build: npm test -w bigstarter
import assert from 'node:assert/strict'
import test from 'node:test'
import { ActionError, ESCALATION_LABEL, escalateToOwner, escalationBody, escalationTitle, forgetEscalations } from '../dist/github-actions.js'
import { beforeEach } from 'node:test'

beforeEach(() => forgetEscalations())

const repo = { owner: 'acme', repo: 'widget' }
const json = (status, body) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } })
const ESC = {
  title: 'Switch the session store to Redis?',
  context: 'Sessions are in memory and lost on restart. A durable store is needed before the beta.',
  options: [
    { label: 'Redis', description: 'Managed Redis.', pros: ['fast', 'standard'], cons: ['new dependency', 'a monthly cost'] },
    { label: 'Postgres table', description: 'Reuse the database.', pros: [], cons: ['slower'] },
  ],
  recommendation: 'Postgres table: no new dependency, enough for the beta.',
  urgency: 'high',
  impact_if_no_response: 'Sessions stay in memory; the beta date is at risk.',
}

function fake(routes) {
  const calls = []
  const impl = async (url, init = {}) => {
    const u = new URL(url)
    const key = `${init.method ?? 'GET'} ${u.pathname}`
    calls.push({ key, query: u.search, body: init.body ? JSON.parse(init.body) : null })
    const r = routes[key]
    if (!r) throw new Error(`unexpected ${key}`)
    return typeof r === 'function' ? r(init) : r
  }
  return { impl, calls, did: (k) => calls.some((c) => c.key === k), body: (k) => calls.find((c) => c.key === k)?.body }
}

test('the issue carries what the owner needs to decide, and mentions them', () => {
  const body = escalationBody('acme', ESC)
  assert.ok(body.startsWith('@acme an agent working on this project needs a decision'))
  for (const part of ['**Urgency:** high', '## Context', 'lost on restart', '### A. Redis', '### B. Postgres table', '  - fast', '  - new dependency', '  - none given', '## Recommendation', 'Postgres table: no new dependency', '## If there is no answer', 'beta date is at risk', 'kap_escalate_to_admin']) {
    assert.ok(body.includes(part), part)
  }
  assert.equal(escalationTitle(ESC), 'Escalation (high): Switch the session store to Redis?')
  assert.ok(escalationBody('acme', { ...ESC, options: [] }).includes('No options were given.'))
})

test('delivery: creates the labelled issue, and the same escalation twice is one issue', async () => {
  const f = fake({
    'GET /repos/acme/widget/issues': json(200, []),
    'POST /repos/acme/widget/issues': (init) => json(201, { number: 12, html_url: 'https://github.com/acme/widget/issues/12', labels: JSON.parse(init.body).labels.map((name) => ({ name })) }),
  })
  const r = await escalateToOwner(repo, ESC, 'tok', f.impl)
  assert.deepEqual({ ...r }, { delivered: true, deduplicated: false, url: 'https://github.com/acme/widget/issues/12', number: 12, label_applied: true, note: null })
  assert.match(f.calls[0].query, /labels=kap-escalation&state=open/)
  const sent = f.body('POST /repos/acme/widget/issues')
  assert.deepEqual(sent.labels, [ESCALATION_LABEL]); assert.equal(sent.title, escalationTitle(ESC)); assert.match(sent.body, /^@acme /)

  forgetEscalations()
  const again = fake({ 'GET /repos/acme/widget/issues': json(200, [{ number: 12, title: escalationTitle(ESC), html_url: 'https://github.com/acme/widget/issues/12', labels: [] }]) })
  const d = await escalateToOwner(repo, ESC, 'tok', again.impl)
  assert.equal(d.deduplicated, true); assert.equal(d.number, 12); assert.ok(!again.did('POST /repos/acme/widget/issues'), 'no second issue')
  // a retry right after the first call: GitHub's label listing has not caught up, memory answers
  forgetEscalations()
  const retry = fake({ 'GET /repos/acme/widget/issues': json(200, []), 'POST /repos/acme/widget/issues': json(201, { number: 20, html_url: 'u20', labels: [{ name: ESCALATION_LABEL }] }) })
  const first = await escalateToOwner(repo, ESC, 'tok', retry.impl)
  const second = await escalateToOwner(repo, ESC, 'tok', retry.impl)
  assert.equal(first.number, 20); assert.equal(second.deduplicated, true); assert.equal(second.number, 20)
  assert.equal(retry.calls.filter((c) => c.key === 'POST /repos/acme/widget/issues').length, 1, 'one issue, not two')
  forgetEscalations()
  const pr = fake({ 'GET /repos/acme/widget/issues': json(200, [{ number: 3, title: escalationTitle(ESC), html_url: 'u', labels: [], pull_request: {} }]), 'POST /repos/acme/widget/issues': json(201, { number: 4, html_url: 'v', labels: [{ name: ESCALATION_LABEL }] }) })
  assert.equal((await escalateToOwner(repo, ESC, 'tok', pr.impl)).deduplicated, false, 'a pull request is not an escalation')
})

test('delivery: without the label the owner is still mentioned, without a token it says so, errors are explained', async () => {
  const nolabel = fake({ 'GET /repos/acme/widget/issues': json(200, []), 'POST /repos/acme/widget/issues': json(201, { number: 5, html_url: 'u', labels: [] }) })
  const r = await escalateToOwner(repo, ESC, 'tok', nolabel.impl)
  assert.equal(r.delivered, true); assert.equal(r.label_applied, false); assert.match(r.note, /notified by the mention/)
  await assert.rejects(escalateToOwner(repo, ESC, undefined, async () => { throw new Error('must not be called') }), /No GitHub token/)
  forgetEscalations()
  const off = fake({ 'GET /repos/acme/widget/issues': json(200, []), 'POST /repos/acme/widget/issues': json(410) })
  await assert.rejects(escalateToOwner(repo, ESC, 'tok', off.impl), /disabled/)
  forgetEscalations()
  const denied = fake({ 'GET /repos/acme/widget/issues': json(403), 'POST /repos/acme/widget/issues': json(404) })
  await assert.rejects(escalateToOwner(repo, ESC, 'tok', denied.impl), ActionError, 'a listing refused is tolerated, the creation error is reported')
})
