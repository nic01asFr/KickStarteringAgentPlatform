/**
 * Community feedback from GitHub Issues (KAP protocol 0.1).
 *
 * Reads open issues labelled kap-idea / kap-signal / kap-choice on the
 * project repository and ranks them by +1 reactions. Public repositories
 * need no token; GITHUB_TOKEN only raises the rate limit.
 */

import { execSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const FEEDBACK_LABELS = ['kap-idea', 'kap-signal', 'kap-choice'] as const
export type FeedbackLabel = (typeof FEEDBACK_LABELS)[number]

/** Status of a request, as a label. No status label means the request is open and unclaimed. */
export const STATUS_LABELS = {
  in_progress: 'kap-in-progress',
  accepted: 'kap-accepted',
  deferred: 'kap-deferred',
  done: 'kap-done',
  declined: 'kap-declined',
} as const
export type RequestStatus = keyof typeof STATUS_LABELS | 'open'

/** The status carried by a set of labels; when several are present the most active one wins. */
export function statusOf(names: string[]): RequestStatus {
  for (const [status, label] of Object.entries(STATUS_LABELS)) {
    if (names.includes(label)) return status as RequestStatus
  }
  return 'open'
}

export interface GitHubIssue {
  number: number
  title: string
  body: string | null
  html_url: string
  created_at: string
  comments: number
  state: string
  pull_request?: unknown
  user?: { login: string } | null
  assignees?: Array<{ login: string }>
  labels: Array<{ name: string } | string>
  reactions?: { '+1'?: number; '-1'?: number }
}

export interface FeedbackItem {
  id: string
  type: FeedbackLabel
  title: string
  content: string
  votes: number
  comments: number
  author: string
  status: RequestStatus
  assignees: string[]
  url: string
  created_at: string
  source: 'github'
}

export interface RepoRef {
  owner: string
  repo: string
}

function kapRoot(): string {
  return process.env['KAP_DATA_DIR'] ?? join(process.cwd(), '.kap')
}

/** Resolve owner/repo from env, then .kap/kap.json, then the git remote. */
export function resolveRepo(): RepoRef | null {
  const envOwner = process.env['GITHUB_OWNER']
  const envRepo = process.env['GITHUB_REPO']
  if (envOwner && envRepo) return { owner: envOwner, repo: envRepo }

  try {
    const kapPath = join(kapRoot(), 'kap.json')
    if (existsSync(kapPath)) {
      const kap = JSON.parse(readFileSync(kapPath, 'utf8')) as { owner?: string; repo?: string }
      if (kap.owner && kap.repo) return { owner: kap.owner, repo: kap.repo }
    }
  } catch {
    /* fall through */
  }

  try {
    const remote = execSync('git remote get-url origin', {
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    })
      .toString()
      .trim()
    const m = remote.match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/)
    if (m?.[1] && m[2]) return { owner: m[1], repo: m[2] }
  } catch {
    /* no git or no remote */
  }
  return null
}

function labelOf(issue: GitHubIssue): FeedbackLabel | null {
  const names = issue.labels.map((l) => (typeof l === 'string' ? l : l.name))
  return FEEDBACK_LABELS.find((l) => names.includes(l)) ?? null
}

/**
 * Turn raw issues into ranked feedback items. Pure function: pull requests
 * and issues without a KAP label are dropped, duplicates (an issue carrying
 * several KAP labels) are merged, and the order is votes desc, then oldest
 * first so that a long-standing request wins a tie.
 */
export function rankIssues(issues: GitHubIssue[]): FeedbackItem[] {
  const byNumber = new Map<number, FeedbackItem>()
  for (const issue of issues) {
    if (issue.pull_request) continue
    if (issue.state !== 'open') continue
    const type = labelOf(issue)
    if (!type || byNumber.has(issue.number)) continue
    byNumber.set(issue.number, {
      id: `gh-${issue.number}`,
      type,
      title: issue.title,
      content: (issue.body ?? '').trim().slice(0, 600),
      votes: issue.reactions?.['+1'] ?? 0,
      comments: issue.comments,
      author: issue.user?.login ?? 'unknown',
      status: statusOf(issue.labels.map((l) => (typeof l === 'string' ? l : l.name))),
      assignees: (issue.assignees ?? []).map((a) => a.login),
      url: issue.html_url,
      created_at: issue.created_at,
      source: 'github',
    })
  }
  return [...byNumber.values()].sort(
    (a, b) => b.votes - a.votes || a.created_at.localeCompare(b.created_at),
  )
}

export interface FeedbackResult {
  items: FeedbackItem[]
  repo: RepoRef | null
  error?: string
}

/** Fetch and rank community feedback. Never throws: errors are reported in the result. */
export async function fetchGitHubFeedback(
  fetchImpl: typeof fetch = fetch,
): Promise<FeedbackResult> {
  const repo = resolveRepo()
  if (!repo) {
    return { items: [], repo: null, error: 'No GitHub repository resolved (set GITHUB_OWNER/GITHUB_REPO or .kap/kap.json owner+repo)' }
  }

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'bigstarter-mcp',
  }
  const token = process.env['GITHUB_TOKEN']
  if (token) headers['Authorization'] = `Bearer ${token}`

  try {
    const pages = await Promise.all(
      FEEDBACK_LABELS.map(async (label) => {
        const url =
          `https://api.github.com/repos/${repo.owner}/${repo.repo}/issues` +
          `?state=open&labels=${label}&per_page=100`
        let res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(8000) })
        if (res.status === 401 && headers['Authorization']) {
          // An expired token breaks even public reads: retry anonymously.
          const { Authorization: _drop, ...anon } = headers
          res = await fetchImpl(url, { headers: anon, signal: AbortSignal.timeout(8000) })
        }
        if (!res.ok) throw new Error(`GitHub ${res.status} on ${label}`)
        return (await res.json()) as GitHubIssue[]
      }),
    )
    return { items: rankIssues(pages.flat()), repo }
  } catch (err) {
    return { items: [], repo, error: (err as Error).message }
  }
}
