/**
 * Community requests (KAP protocol): open GitHub issues labelled kap-idea,
 * kap-signal or kap-choice, voted with +1 reactions. Pure and shared by the
 * build (server) and the page (live refresh in the browser).
 */

export const FEEDBACK_LABELS = ['kap-idea', 'kap-signal', 'kap-choice'] as const
export type FeedbackType = (typeof FEEDBACK_LABELS)[number]

export interface RawIssue {
  assignees?: Array<{ login: string }>
  number: number
  title: string
  html_url: string
  created_at: string
  state: string
  pull_request?: unknown
  labels: Array<{ name: string } | string>
  reactions?: { '+1'?: number }
}

export type RequestStatus = 'open' | 'in_progress' | 'accepted' | 'deferred' | 'done' | 'declined'

const STATUS_LABELS: Array<[Exclude<RequestStatus, 'open'>, string]> = [
  ['in_progress', 'kap-in-progress'],
  ['accepted', 'kap-accepted'],
  ['deferred', 'kap-deferred'],
  ['done', 'kap-done'],
  ['declined', 'kap-declined'],
]

export const STATUS_TEXT: Record<Exclude<RequestStatus, 'open'>, string> = {
  in_progress: 'In progress',
  accepted: 'Accepted',
  deferred: 'Deferred',
  done: 'Done',
  declined: 'Declined',
}

export interface CommunityRequest {
  number: number
  type: FeedbackType
  status: RequestStatus
  assignees: string[]
  title: string
  votes: number
  url: string
  created_at: string
}

/**
 * Keep the open KAP issues, drop pull requests and duplicates (an issue with
 * several KAP labels counts once), and rank by votes, oldest first on a tie.
 */
export function toRequests(issues: RawIssue[]): CommunityRequest[] {
  const seen = new Map<number, CommunityRequest>()
  for (const issue of issues) {
    if (issue.pull_request || issue.state !== 'open' || seen.has(issue.number)) continue
    const names = issue.labels.map((l) => (typeof l === 'string' ? l : l.name))
    const type = FEEDBACK_LABELS.find((l) => names.includes(l))
    if (!type) continue
    seen.set(issue.number, {
      number: issue.number,
      type,
      title: issue.title,
      status: STATUS_LABELS.find(([, label]) => names.includes(label))?.[0] ?? 'open',
      assignees: (issue.assignees ?? []).map((a) => a.login),
      votes: issue.reactions?.['+1'] ?? 0,
      url: issue.html_url,
      created_at: issue.created_at,
    })
  }
  return [...seen.values()].sort((a, b) => b.votes - a.votes || a.created_at.localeCompare(b.created_at))
}

export const TYPE_LABEL: Record<FeedbackType, string> = {
  'kap-idea': 'Idea',
  'kap-signal': 'Signal',
  'kap-choice': 'Choice',
}

export function proposalUrl(owner: string, repo: string): string {
  return `https://github.com/${owner}/${repo}/issues/new?labels=kap-idea&title=Idea%3A+`
}
