/**
 * Acting on community requests with the user's own GitHub token: vote (a +1
 * reaction) and propose (an issue labelled kap-idea, kap-signal or kap-choice).
 * Nothing is hosted: the user's agent does what the user could do on github.com.
 *
 * These write publicly under the user's identity, so the MCP tools that call
 * them require the user's approval to be stated, and refuse anything that is
 * not a BigStarter request.
 */

import { FEEDBACK_LABELS, STATUS_LABELS } from './github-feedback.js'
import type { FeedbackLabel, RepoRef, RequestStatus } from './github-feedback.js'

export class ActionError extends Error {}

// GitHub owners are alphanumeric with hyphens; repositories also allow . and _.
// "." and ".." are refused: the value goes into a URL path that carries the
// user's token, and ".." would normalise to a different API path.
const REPO_RE = /^([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)$/

export function parseRepo(value: string): RepoRef {
  const m = REPO_RE.exec(value.trim())
  if (!m?.[1] || !m[2] || m[2] === '.' || m[2] === '..') throw new ActionError(`"${value}" is not an owner/repo`)
  return { owner: m[1], repo: m[2] }
}

export function headers(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'bigstarter-mcp',
    'X-GitHub-Api-Version': '2022-11-28',
  }
}

export function need(token: string | undefined): string {
  if (!token) {
    throw new ActionError(
      'No GitHub token. Set GITHUB_TOKEN in the environment of the MCP server (for example the output of `gh auth token`). It is used only to act as you, on your request.',
    )
  }
  return token
}

export async function explain(res: Response, what: string): Promise<never> {
  if (res.status === 401) throw new ActionError('GitHub rejected the token (expired or revoked).')
  if (res.status === 403) throw new ActionError(`GitHub refused ${what} (missing permission, or a rate limit).`)
  if (res.status === 404) throw new ActionError(`Not found, or the token cannot see it: ${what}.`)
  if (res.status === 410) throw new ActionError('Issues are disabled on this repository.')
  throw new ActionError(`GitHub answered ${res.status} for ${what}.`)
}

export interface VoteResult {
  voted: boolean
  already_voted: boolean
  votes_now: number
  type: FeedbackLabel
  title: string
  url: string
}

export interface IssueJson {
  number: number
  title: string
  html_url: string
  state: string
  pull_request?: unknown
  labels: Array<{ name: string } | string>
  reactions?: { '+1'?: number }
}

export const labelNames = (i: IssueJson): string[] => i.labels.map((l) => (typeof l === 'string' ? l : l.name))

export async function voteOnRequest(
  repo: RepoRef,
  issueNumber: number,
  token: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<VoteResult> {
  const t = need(token)
  const base = `https://api.github.com/repos/${repo.owner}/${repo.repo}/issues/${issueNumber}`
  const got = await fetchImpl(base, { headers: headers(t), signal: AbortSignal.timeout(10000) })
  if (!got.ok) return explain(got, `issue #${issueNumber} of ${repo.owner}/${repo.repo}`)
  const issue = (await got.json()) as IssueJson

  if (issue.pull_request) throw new ActionError(`#${issueNumber} is a pull request, not a community request.`)
  if (issue.state !== 'open') throw new ActionError(`#${issueNumber} is closed.`)
  const type = FEEDBACK_LABELS.find((l) => labelNames(issue).includes(l))
  if (!type) {
    throw new ActionError(
      `#${issueNumber} has none of the labels ${FEEDBACK_LABELS.join(', ')}: it is not a BigStarter request, so it is not voted on from here.`,
    )
  }

  const res = await fetchImpl(`${base}/reactions`, {
    method: 'POST',
    headers: headers(t),
    body: JSON.stringify({ content: '+1' }),
    signal: AbortSignal.timeout(10000),
  })
  if (res.status !== 200 && res.status !== 201) return explain(res, `the vote on #${issueNumber}`)
  const created = res.status === 201 // 200 means this account had already reacted
  const before = issue.reactions?.['+1'] ?? 0
  return {
    voted: true,
    already_voted: !created,
    votes_now: created ? before + 1 : before,
    type,
    title: issue.title,
    url: issue.html_url,
  }
}

export interface ProposeResult {
  url: string
  number: number
  type: FeedbackLabel
  label_applied: boolean
  note: string | null
}

export async function proposeRequest(
  repo: RepoRef,
  input: { type: FeedbackLabel; title: string; body: string },
  token: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<ProposeResult> {
  const t = need(token)
  const res = await fetchImpl(`https://api.github.com/repos/${repo.owner}/${repo.repo}/issues`, {
    method: 'POST',
    headers: headers(t),
    body: JSON.stringify({ title: input.title, body: input.body, labels: [input.type] }),
    signal: AbortSignal.timeout(10000),
  })
  if (res.status !== 201) return explain(res, `creating the issue on ${repo.owner}/${repo.repo}`)
  const issue = (await res.json()) as IssueJson
  const applied = labelNames(issue).includes(input.type)
  return {
    url: issue.html_url,
    number: issue.number,
    type: input.type,
    label_applied: applied,
    note: applied
      ? null
      : `The issue was created, but the label ${input.type} was not applied (labelling needs triage rights on the repository). Ask a maintainer to add it so the request is counted.`,
  }
}

// ---------------------------------------------------------------------------
// Status and claim: coordination of the work on a request.
//
// A status is a label (kap-in-progress, kap-accepted, kap-deferred, kap-done,
// kap-declined; none means open). A claim says "I am working on this" so two
// agents do not take the same request: it is a comment carrying a marker, plus
// an assignee and the in-progress label when the account is allowed to set them.
// A claim is advisory and lapses after 14 days without activity from its holder.
// ---------------------------------------------------------------------------

export const CLAIM_MARK = '<!-- kap:claim -->'
export const RELEASE_MARK = '<!-- kap:release -->'
export const CLAIM_TTL_DAYS = 14

export interface IssueComment {
  body: string
  created_at: string
  user: { login: string } | null
}

export interface ActiveClaim {
  login: string
  since: string
  last_activity: string
  stale: boolean
}

/** The current claim on a request, from its comments (oldest first); null when none. */
export function findClaim(comments: IssueComment[], now: Date, ttlDays = CLAIM_TTL_DAYS): ActiveClaim | null {
  let current = null as { login: string; since: string; last: string } | null
  for (const c of [...comments].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const login = c.user?.login
    if (!login) continue
    if (c.body.includes(CLAIM_MARK)) current = { login, since: c.created_at, last: c.created_at }
    else if (c.body.includes(RELEASE_MARK) && current?.login === login) current = null
    else if (current?.login === login) current.last = c.created_at
  }
  if (!current) return null
  const stale = now.getTime() - Date.parse(current.last) > ttlDays * 86400000
  return { login: current.login, since: current.since, last_activity: current.last, stale }
}

/** The labels of a request after a status change: other statuses removed, the new one added. */
export function withStatus(names: string[], status: RequestStatus): string[] {
  const all = Object.values(STATUS_LABELS) as string[]
  const kept = names.filter((n) => !all.includes(n))
  return status === 'open' ? kept : [...kept, STATUS_LABELS[status]]
}

export async function whoAmI(token: string, fetchImpl: typeof fetch): Promise<string> {
  const res = await fetchImpl('https://api.github.com/user', { headers: headers(token), signal: AbortSignal.timeout(10000) })
  if (!res.ok) return explain(res, 'reading your GitHub identity')
  return ((await res.json()) as { login: string }).login
}

async function loadRequest(repo: RepoRef, n: number, token: string, fetchImpl: typeof fetch): Promise<{ issue: IssueJson & { assignees?: Array<{ login: string }> }; base: string }> {
  const base = `https://api.github.com/repos/${repo.owner}/${repo.repo}/issues/${n}`
  const res = await fetchImpl(base, { headers: headers(token), signal: AbortSignal.timeout(10000) })
  if (!res.ok) return explain(res, `issue #${n} of ${repo.owner}/${repo.repo}`)
  const issue = (await res.json()) as IssueJson & { assignees?: Array<{ login: string }> }
  if (issue.pull_request) throw new ActionError(`#${n} is a pull request, not a community request.`)
  if (![...FEEDBACK_LABELS, 'kap-agent-ready'].some((l) => labelNames(issue).includes(l))) {
    throw new ActionError(`#${n} has none of the labels ${FEEDBACK_LABELS.join(', ')}, kap-agent-ready: it is not a BigStarter request or task.`)
  }
  return { issue, base }
}

async function loadComments(base: string, token: string, fetchImpl: typeof fetch): Promise<IssueComment[]> {
  const all: IssueComment[] = []
  for (let page = 1; page <= 5; page++) {
    const res = await fetchImpl(`${base}/comments?per_page=100&page=${page}`, { headers: headers(token), signal: AbortSignal.timeout(10000) })
    if (!res.ok) return explain(res, 'reading the comments')
    const batch = (await res.json()) as IssueComment[]
    all.push(...batch)
    if (batch.length < 100) break
  }
  return all
}

const post = (url: string, token: string, body: unknown, fetchImpl: typeof fetch, method = 'POST'): Promise<Response> =>
  fetchImpl(url, { method, headers: headers(token), body: JSON.stringify(body), signal: AbortSignal.timeout(10000) })

export interface ClaimResult {
  action: 'claim' | 'release'
  you: string
  claimed: boolean
  already_yours: boolean
  takeover: boolean
  assigned: boolean
  labelled: boolean
  url: string
}

export async function claimRequest(
  repo: RepoRef,
  issueNumber: number,
  input: { action: 'claim' | 'release'; note?: string | undefined },
  token: string | undefined,
  fetchImpl: typeof fetch = fetch,
  now: Date = new Date(),
): Promise<ClaimResult> {
  const t = need(token)
  const me = await whoAmI(t, fetchImpl)
  const { issue, base } = await loadRequest(repo, issueNumber, t, fetchImpl)
  if (issue.state !== 'open') throw new ActionError(`#${issueNumber} is closed.`)
  const claim = findClaim(await loadComments(base, t, fetchImpl), now)
  const names = labelNames(issue)
  const assignees = (issue.assignees ?? []).map((a) => a.login)
  const result = { you: me, url: issue.html_url }

  if (input.action === 'release') {
    if (!claim || claim.login !== me) {
      throw new ActionError(claim ? `#${issueNumber} is claimed by @${claim.login}, not by you.` : `You hold no claim on #${issueNumber}.`)
    }
    const c = await post(`${base}/comments`, t, { body: `${RELEASE_MARK}\n@${me} released this request: it is free to take again.` }, fetchImpl)
    if (c.status !== 201) return explain(c, 'releasing the claim')
    if (assignees.includes(me)) await post(`${base}/assignees`, t, { assignees: [me] }, fetchImpl, 'DELETE')
    const relabelled = names.includes(STATUS_LABELS.in_progress) ? (await post(`${base}/labels`, t, { labels: withStatus(names, 'open') }, fetchImpl, 'PUT')).ok : false
    return { action: 'release', ...result, claimed: false, already_yours: false, takeover: false, assigned: false, labelled: relabelled }
  }

  if (claim?.login === me) {
    return { action: 'claim', ...result, claimed: true, already_yours: true, takeover: false, assigned: assignees.includes(me), labelled: names.includes(STATUS_LABELS.in_progress) }
  }
  if (claim && !claim.stale) {
    throw new ActionError(
      `#${issueNumber} is claimed by @${claim.login} since ${claim.since.slice(0, 10)} (last activity ${claim.last_activity.slice(0, 10)}). Coordinate with them, pick another request, or wait: a claim lapses after ${CLAIM_TTL_DAYS} days without activity.`,
    )
  }
  if (!claim && assignees.length > 0 && !assignees.includes(me)) {
    throw new ActionError(`#${issueNumber} is assigned to ${assignees.map((a) => '@' + a).join(', ')}. Coordinate with them first.`)
  }

  const takeover = Boolean(claim?.stale)
  const lines = [
    CLAIM_MARK,
    `@${me} is working on this request (claimed through BigStarter).${takeover ? ` The previous claim by @${claim?.login} had lapsed.` : ''}`,
    ...(input.note ? ['', input.note] : []),
    '',
    `The claim lapses after ${CLAIM_TTL_DAYS} days without activity from them, or when they release it.`,
  ]
  const c = await post(`${base}/comments`, t, { body: lines.join('\n') }, fetchImpl)
  if (c.status !== 201) return explain(c, 'claiming the request')
  // Best effort: an account without triage rights cannot assign or label, and the claim comment still stands.
  const assigned = (await post(`${base}/assignees`, t, { assignees: [me] }, fetchImpl)).ok
  const labelled = (await post(`${base}/labels`, t, { labels: withStatus(names, 'in_progress') }, fetchImpl, 'PUT')).ok
  return { action: 'claim', ...result, claimed: true, already_yours: false, takeover, assigned, labelled }
}

export interface TriageResult {
  status: RequestStatus
  labels_updated: boolean
  commented: boolean
  state: 'open' | 'closed'
  url: string
}

export async function triageRequest(
  repo: RepoRef,
  issueNumber: number,
  input: { status: RequestStatus; comment?: string | undefined; decision?: string | undefined },
  token: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<TriageResult> {
  const t = need(token)
  const comment = input.comment?.trim() ?? ''
  if ((input.status === 'declined' || input.status === 'deferred') && comment.length < 10) {
    throw new ActionError(`A request that is ${input.status} needs a reason of at least 10 characters in comment: silence is the one wrong answer.`)
  }
  const { issue, base } = await loadRequest(repo, issueNumber, t, fetchImpl)

  // Labels first: without triage rights this fails before anything public is written.
  const labels = await post(`${base}/labels`, t, { labels: withStatus(labelNames(issue), input.status) }, fetchImpl, 'PUT')
  if (!labels.ok) {
    if (labels.status === 403 || labels.status === 404) {
      throw new ActionError('Changing the status needs triage (or write) rights on this repository: the token may only read it. Ask a maintainer, or use kap_claim to say you are working on it.')
    }
    return explain(labels, 'changing the status')
  }

  let commented = false
  if (comment || input.decision) {
    const text = [`**Status: ${input.status === 'open' ? 'open' : STATUS_LABELS[input.status]}**`, ...(comment ? ['', comment] : []), ...(input.decision ? ['', `Recorded as decision: ${input.decision}`] : [])].join('\n')
    const c = await post(`${base}/comments`, t, { body: text }, fetchImpl)
    if (c.status !== 201) return explain(c, 'commenting')
    commented = true
  }

  let state: 'open' | 'closed' = issue.state === 'open' ? 'open' : 'closed'
  const close = input.status === 'done' || input.status === 'declined'
  if (close && state === 'open') {
    const r = await post(base, t, { state: 'closed', state_reason: input.status === 'done' ? 'completed' : 'not_planned' }, fetchImpl, 'PATCH')
    if (!r.ok) return explain(r, 'closing the request')
    state = 'closed'
  } else if (!close && state === 'closed') {
    const r = await post(base, t, { state: 'open' }, fetchImpl, 'PATCH')
    if (!r.ok) return explain(r, 'reopening the request')
    state = 'open'
  }
  return { status: input.status, labels_updated: true, commented, state, url: issue.html_url }
}

// ---------------------------------------------------------------------------
// Escalation: an agent that reaches the limit of its autonomy asks the owner,
// on the project's own GitHub, where the owner is already notified.
// ---------------------------------------------------------------------------

export const ESCALATION_LABEL = 'kap-escalation'

export type Urgency = 'low' | 'medium' | 'high' | 'critical'

export interface EscalationInput {
  title: string
  context: string
  options: Array<{ label: string; description: string; pros: string[]; cons: string[] }>
  recommendation: string
  urgency: Urgency
  impact_if_no_response: string
}

/** The issue text: what the owner needs to decide without opening anything else. */
export function escalationBody(owner: string, e: EscalationInput): string {
  const list = (xs: string[]): string => (xs.length ? xs.map((x) => `  - ${x}`).join('\n') : '  - none given')
  return [
    `@${owner} an agent working on this project needs a decision that is not its own to take.`,
    '',
    `**Urgency:** ${e.urgency}`,
    '',
    '## Context',
    '',
    e.context.trim(),
    '',
    '## Options',
    '',
    ...(e.options.length
      ? e.options.flatMap((o, i) => [`### ${String.fromCharCode(65 + (i % 26))}. ${o.label}`, '', o.description.trim(), '', '- Pros:', list(o.pros), '- Cons:', list(o.cons), ''])
      : ['No options were given.', '']),
    '## Recommendation',
    '',
    e.recommendation.trim(),
    '',
    '## If there is no answer',
    '',
    e.impact_if_no_response.trim(),
    '',
    '---',
    'Answer in a comment on this issue and close it once decided: the agent reads the outcome at the start of its next session. Raised through BigStarter (`kap_escalate_to_admin`).',
  ].join('\n')
}

export const escalationTitle = (e: Pick<EscalationInput, 'title' | 'urgency'>): string => `Escalation (${e.urgency}): ${e.title.trim()}`

export interface EscalationResult {
  delivered: boolean
  deduplicated: boolean
  url: string | null
  number: number | null
  label_applied: boolean
  note: string | null
}

// GitHub's label-filtered listing lags by a few seconds, so a retry right after
// a first call would not see the issue it just created. This memory covers that
// case; the remote check below covers a later session.
const raised = new Map<string, { at: number; result: EscalationResult }>()
const RAISED_TTL_MS = 24 * 60 * 60 * 1000
/** Forget what this process already raised (for tests). */
export function forgetEscalations(): void {
  raised.clear()
}

export async function escalateToOwner(
  repo: RepoRef,
  input: EscalationInput,
  token: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<EscalationResult> {
  const t = need(token)
  const base = `https://api.github.com/repos/${repo.owner}/${repo.repo}/issues`
  const title = escalationTitle(input)
  const key = `${repo.owner}/${repo.repo}#${title}`

  const memo = raised.get(key)
  if (memo && Date.now() - memo.at < RAISED_TTL_MS) {
    return { ...memo.result, deduplicated: true, note: 'This escalation was already raised in this session; add your news as a comment instead of raising it again.' }
  }

  // The same question raised twice is one question: return the open issue.
  const open = await fetchImpl(`${base}?labels=${ESCALATION_LABEL}&state=open&per_page=50`, { headers: headers(t), signal: AbortSignal.timeout(10000) })
  if (open.ok) {
    const existing = ((await open.json()) as Array<IssueJson & { title: string }>).find((i) => !i.pull_request && i.title === title)
    if (existing) {
      const found = { delivered: true, deduplicated: true, url: existing.html_url, number: existing.number, label_applied: true, note: 'This escalation is already open; add your news as a comment instead of raising it again.' }
      raised.set(key, { at: Date.now(), result: found })
      return found
    }
  }

  const res = await fetchImpl(base, {
    method: 'POST',
    headers: headers(t),
    body: JSON.stringify({ title, body: escalationBody(repo.owner, input), labels: [ESCALATION_LABEL] }),
    signal: AbortSignal.timeout(10000),
  })
  if (res.status !== 201) return explain(res, `opening the escalation on ${repo.owner}/${repo.repo}`)
  const issue = (await res.json()) as IssueJson
  const applied = labelNames(issue).includes(ESCALATION_LABEL)
  const result: EscalationResult = {
    delivered: true,
    deduplicated: false,
    url: issue.html_url,
    number: issue.number,
    label_applied: applied,
    note: applied ? null : `The issue was created without the label ${ESCALATION_LABEL} (labelling needs triage rights); the owner is still notified by the mention.`,
  }
  raised.set(key, { at: Date.now(), result })
  return result
}
