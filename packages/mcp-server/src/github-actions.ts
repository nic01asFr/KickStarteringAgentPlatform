/**
 * Acting on community requests with the user's own GitHub token: vote (a +1
 * reaction) and propose (an issue labelled kap-idea, kap-signal or kap-choice).
 * Nothing is hosted: the user's agent does what the user could do on github.com.
 *
 * These write publicly under the user's identity, so the MCP tools that call
 * them require the user's approval to be stated, and refuse anything that is
 * not a BigStarter request.
 */

import { FEEDBACK_LABELS } from './github-feedback.js'
import type { FeedbackLabel, RepoRef } from './github-feedback.js'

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

function headers(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'bigstarter-mcp',
    'X-GitHub-Api-Version': '2022-11-28',
  }
}

function need(token: string | undefined): string {
  if (!token) {
    throw new ActionError(
      'No GitHub token. Set GITHUB_TOKEN in the environment of the MCP server (for example the output of `gh auth token`). It is used only to act as you, on your request.',
    )
  }
  return token
}

async function explain(res: Response, what: string): Promise<never> {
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

interface IssueJson {
  number: number
  title: string
  html_url: string
  state: string
  pull_request?: unknown
  labels: Array<{ name: string } | string>
  reactions?: { '+1'?: number }
}

const labelNames = (i: IssueJson): string[] => i.labels.map((l) => (typeof l === 'string' ? l : l.name))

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
