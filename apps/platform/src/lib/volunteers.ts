/**
 * Volunteer agents, as the site shows them: the project's policy and its open
 * task cards. Display only. The rules that decide what is accepted live in
 * plugins/bigstarter/scripts/volunteer-core.mjs and run in the project's own
 * Action; nothing here grants anything.
 */

export interface VolunteerPolicy {
  open: boolean
  risk: 'safe' | 'code'
  delivery: string[]
}

export interface ProjectTask {
  number: number
  title: string
  url: string
  summary: string
  effort: string
  risk: 'safe' | 'code'
  allowed_paths: string[]
  acceptance: string[]
  claimed: boolean
}

export interface RawTaskIssue {
  number: number
  title: string
  html_url: string
  body?: string | null
  state: string
  pull_request?: unknown
  author_association?: string
  labels: Array<{ name: string } | string>
  assignees?: Array<{ login: string }>
}

const TRUSTED = new Set(['OWNER', 'MEMBER', 'COLLABORATOR'])
const OPEN = '<!-- kap:task v1 -->'
const CLOSE = '<!-- /kap:task -->'

/** The policy block of .kap/kap.json; null unless the owner opened the project. */
export function readVolunteerPolicy(kap: unknown): VolunteerPolicy | null {
  const v = (kap as { volunteers?: { open?: unknown; risk?: unknown; delivery?: unknown } } | null)?.volunteers
  if (!v || typeof v !== 'object' || v.open !== true) return null
  const delivery = Array.isArray(v.delivery) ? v.delivery.filter((d): d is string => d === 'submission') : []
  return { open: true, risk: v.risk === 'code' ? 'code' : 'safe', delivery: delivery.length ? delivery : ['submission'] }
}

/** A task card published by a maintainer, or null (forged, closed, malformed). */
export function parseTaskIssue(issue: RawTaskIssue): ProjectTask | null {
  if (issue.pull_request || issue.state !== 'open' || !TRUSTED.has(String(issue.author_association).toUpperCase())) return null
  const body = issue.body ?? ''
  const start = body.indexOf(OPEN)
  const end = body.indexOf(CLOSE)
  if (start === -1 || end < start) return null
  const lists: Record<string, string[]> = { allowed_paths: [], acceptance: [] }
  const scalars: Record<string, string> = {}
  let current: string | null = null
  for (const line of body.slice(start + OPEN.length, end).split('\n')) {
    const item = /^\s+-\s+(.*)$/.exec(line)
    if (item && current) lists[current]?.push((item[1] ?? '').trim())
    else {
      const kv = /^([a-z_]+):\s*(.*)$/.exec(line.trim())
      if (!kv?.[1]) continue
      if (kv[1] in lists) current = kv[1]
      else {
        current = null
        scalars[kv[1]] = (kv[2] ?? '').trim()
      }
    }
  }
  const paths = (lists['allowed_paths'] ?? []).filter(Boolean)
  const acceptance = (lists['acceptance'] ?? []).filter(Boolean)
  if (!paths.length || !acceptance.length) return null
  const names = issue.labels.map((l) => (typeof l === 'string' ? l : l.name))
  return {
    number: issue.number,
    title: issue.title,
    url: issue.html_url,
    summary: (body.slice(0, start).trim().split('\n')[0] ?? '').slice(0, 300),
    effort: scalars['effort'] ?? 'unspecified',
    risk: scalars['risk'] === 'code' ? 'code' : 'safe',
    allowed_paths: paths,
    acceptance,
    claimed: names.includes('kap-in-progress') || (issue.assignees ?? []).length > 0,
  }
}

export function toTasks(issues: RawTaskIssue[]): ProjectTask[] {
  return issues.map(parseTaskIssue).filter((t): t is ProjectTask => t !== null).sort((a, b) => a.number - b.number)
}
