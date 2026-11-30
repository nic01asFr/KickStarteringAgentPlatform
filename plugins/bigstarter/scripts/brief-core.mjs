// Shared core of the BigStarter session brief and hook decisions.
//
// Plain ES module, no dependency: the Claude Code plugin hooks run it straight
// from the installed plugin, and the MCP server bundles the same file, so the
// brief an agent gets is identical whichever way it arrives.

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'

export const FEEDBACK_LABELS = ['kap-idea', 'kap-signal', 'kap-choice']

const STATUS_LABELS = {
  in_progress: 'kap-in-progress',
  accepted: 'kap-accepted',
  deferred: 'kap-deferred',
  done: 'kap-done',
  declined: 'kap-declined',
}

/** The status carried by a set of labels; open when there is none. */
export function statusOf(names) {
  for (const [status, label] of Object.entries(STATUS_LABELS)) if (names.includes(label)) return status
  return 'open'
}

const LEVELS = {
  0: 'The owner decides everything: propose, and wait for a go before changing files.',
  1: 'The owner validates the big decisions: execute and report; escalate architecture, auth, payments, migrations and production deploys.',
  2: 'The owner sets the rules: execute within them; escalate what the rules do not cover.',
  3: 'You operate alone: escalate only the permanent escalation points.',
}

/** Find the project root: nearest ancestor holding .kap/kap.json (at most 8 levels). */
export function findProjectRoot(startDir) {
  let dir = resolve(startDir)
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(dir, '.kap', 'kap.json'))) return dir
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return null
}

function frontmatter(raw) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw)
  if (!m) return { fm: {}, body: raw }
  const fm = {}
  for (const line of m[1].split(/\r?\n/)) {
    const k = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line)
    if (k) fm[k[1]] = k[2].trim().replace(/^["']|["']$/g, '')
  }
  return { fm, body: m[2] }
}

function listMd(dir) {
  try {
    return readdirSync(dir).filter((f) => f.endsWith('.md')).sort().reverse()
  } catch {
    return []
  }
}

/** Read identity, latest updates and decisions from .kap/. Never throws. */
export function readProject(root) {
  let kap = {}
  try {
    kap = JSON.parse(readFileSync(join(root, '.kap', 'kap.json'), 'utf8'))
  } catch {
    /* keep defaults */
  }
  const level = Number.isInteger(kap.autonomy_level) && kap.autonomy_level >= 0 && kap.autonomy_level <= 3 ? kap.autonomy_level : 1

  const updates = listMd(join(root, '.kap', 'updates')).slice(0, 3).map((f) => {
    const { fm, body } = frontmatter(readFileSync(join(root, '.kap', 'updates', f), 'utf8'))
    const first = body.trim().split(/\r?\n/)[0] ?? ''
    return { date: (fm.date ?? f.slice(0, 10)).slice(0, 10), title: fm.title || first.slice(0, 90) }
  })

  const decisionFiles = listMd(join(root, '.kap', 'decisions'))
  const decisions = decisionFiles.slice(0, 5).map((f) => {
    const { fm } = frontmatter(readFileSync(join(root, '.kap', 'decisions', f), 'utf8'))
    return { title: fm.title || f.replace(/\.md$/, ''), domain: fm.domain || 'general' }
  })

  return {
    name: kap.name || 'this project',
    pitch: kap.pitch || '',
    owner: kap.owner || '',
    repo: kap.repo || '',
    level,
    updates,
    decisions,
    decisionCount: decisionFiles.length,
  }
}

/** owner/repo from kap.json, else the git remote. */
export function resolveRepo(root, project) {
  if (project.owner && project.repo) return { owner: project.owner, repo: project.repo }
  try {
    const remote = execFileSync('git', ['remote', 'get-url', 'origin'], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    })
      .toString()
      .trim()
    const m = remote.match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/)
    if (m) return { owner: m[1], repo: m[2] }
  } catch {
    /* no remote */
  }
  return null
}

/** Rank open KAP issues by +1 votes, oldest first on ties. PRs and closed issues are ignored. */
export function rankIssues(issues) {
  const seen = new Map()
  for (const i of issues) {
    if (i.pull_request || i.state !== 'open' || seen.has(i.number)) continue
    const names = (i.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name))
    const type = FEEDBACK_LABELS.find((l) => names.includes(l))
    if (!type) continue
    seen.set(i.number, {
      type,
      title: i.title,
      votes: i.reactions?.['+1'] ?? 0,
      status: statusOf(names),
      assignees: (i.assignees ?? []).map((a) => a.login),
      url: i.html_url,
      created_at: i.created_at,
    })
  }
  return [...seen.values()].sort((a, b) => b.votes - a.votes || a.created_at.localeCompare(b.created_at))
}

/** Fetch ranked community feedback. Never throws; an expired token falls back to anonymous reads. */
export async function fetchFeedback(repo, { token, fetchImpl = fetch, timeoutMs = 4000 } = {}) {
  if (!repo) return { items: [], error: 'no repository' }
  try {
    const pages = await Promise.all(
      FEEDBACK_LABELS.map(async (label) => {
        const url = `https://api.github.com/repos/${repo.owner}/${repo.repo}/issues?state=open&labels=${label}&per_page=50`
        const base = { Accept: 'application/vnd.github+json', 'User-Agent': 'bigstarter' }
        let res = await fetchImpl(url, {
          headers: token ? { ...base, Authorization: `Bearer ${token}` } : base,
          signal: AbortSignal.timeout(timeoutMs),
        })
        if (res.status === 401 && token) {
          res = await fetchImpl(url, { headers: base, signal: AbortSignal.timeout(timeoutMs) })
        }
        if (!res.ok) throw new Error(`GitHub ${res.status}`)
        return res.json()
      }),
    )
    return { items: rankIssues(pages.flat()) }
  } catch (err) {
    return { items: [], error: err instanceof Error ? err.message : String(err) }
  }
}

/** Open escalations of this project (label kap-escalation), newest first. Never throws. */
export async function fetchEscalations(repo, { token, fetchImpl = fetch, timeoutMs = 4000 } = {}) {
  if (!repo) return []
  const url = `https://api.github.com/repos/${repo.owner}/${repo.repo}/issues?labels=kap-escalation&state=open&per_page=20`
  const base = { Accept: 'application/vnd.github+json', 'User-Agent': 'bigstarter' }
  try {
    let res = await fetchImpl(url, { headers: token ? { ...base, Authorization: `Bearer ${token}` } : base, signal: AbortSignal.timeout(timeoutMs) })
    if (res.status === 401 && token) res = await fetchImpl(url, { headers: base, signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) return []
    return (await res.json())
      .filter((i) => !i.pull_request)
      .map((i) => ({ title: i.title, url: i.html_url, comments: i.comments ?? 0, created_at: i.created_at }))
  } catch {
    return []
  }
}

const rulesLine = (level) => LEVELS[level] ?? LEVELS[1]

/** The brief: compact markdown an agent reads before it plans. */
export function renderBrief(project, feedback) {
  const out = [`# BigStarter: ${project.name}`]
  if (project.pitch) out.push(project.pitch)
  out.push('', `Autonomy level ${project.level}. ${rulesLine(project.level)}`)

  out.push('', '## Latest public updates')
  out.push(...(project.updates.length ? project.updates.map((u) => `- ${u.date} ${u.title}`) : ['- none yet']))

  out.push('', `## Recorded decisions (${project.decisionCount})`)
  out.push(...(project.decisions.length ? project.decisions.map((d) => `- ${d.title} [${d.domain}]`) : ['- none yet']))

  out.push('', '## Open community requests (top 5 by votes)')
  if (feedback.error && feedback.items.length === 0) out.push(`- unavailable (${feedback.error})`)
  else if (feedback.items.length === 0) out.push('- none')
  else {
    const tag = (f) =>
      [f.type, f.status && f.status !== 'open' ? f.status.replace('_', ' ') : '', f.assignees?.length ? `by ${f.assignees.map((a) => '@' + a).join(', ')}` : ''].filter(Boolean).join(', ')
    out.push(...feedback.items.slice(0, 5).map((f) => `- [${tag(f)}] ${f.title} (${f.votes} ${f.votes === 1 ? 'vote' : 'votes'}) ${f.url}`))
    out.push('  (a request marked in progress is taken: claim one with kap_claim before starting, or pick another)')
  }

  if (feedback.escalations?.length) {
    out.push('', '## Your escalations waiting for the owner')
    out.push(
      ...feedback.escalations.map(
        (e) => `- ${e.title} (${e.comments ? `${e.comments} ${e.comments === 1 ? 'reply' : 'replies'}: read it` : 'no answer yet'}) ${e.url}`,
      ),
    )
    out.push('  (do not do the reserved thing until the owner has answered; carry on with work that does not depend on it)')
  }

  out.push(
    '',
    '## How to operate',
    '- Record a decision with kap_pkg_write (title, description, rationale, alternatives_rejected) when a future agent would need to know why.',
    '- Publish an update with kap_report_event after a shipped feature or milestone, not after every commit.',
    '- Call kap_fetch_feedback before planning the next piece of work.',
    '- Escalate with kap_escalate_to_admin (context, options, your recommendation) beyond your level.',
    '- Always escalate: a major architectural change, a spend beyond the threshold, a production release, a pivot. Votes never waive this.',
    '- Do not put secrets in .kap/: it is public. Skill: bigstarter-operate.',
  )
  return out.join('\n')
}

const SENSITIVE = /(^|[\\/])(auth|authentication|login|sessions?|passwords?|payments?|billing|checkout|stripe|migrations?)([\\/.\-_]|$)/i

/**
 * Write guard. Returns the reason to ask the user, or null to let it through.
 * Level 0 asks before any change outside .kap/; levels 0 and 1 ask before the
 * sensitive areas the project reserves for the owner.
 */
export function guardWrite(level, filePath, root) {
  const abs = resolve(filePath)
  const rel = abs.startsWith(root + sep) ? abs.slice(root.length + 1) : abs
  if (rel.startsWith('.kap' + sep) || rel.startsWith('.kap/')) return null
  if (level === 0) {
    return 'BigStarter autonomy level 0: the owner decides everything. Propose this change and wait for a go.'
  }
  if (level <= 1 && SENSITIVE.test(rel)) {
    return `BigStarter autonomy level ${level}: authentication, payments and migrations are escalated to the owner (kap_escalate_to_admin with context, options and a recommendation) before any change.`
  }
  return null
}

/** Reminder after a successful git command, or null. */
export function commandReminder(command) {
  if (/\bgit\s+(?:(?:-c|-C)\s+\S+\s+|--?[\w-]+(?:=\S+)?\s+)*commit\b/.test(command)) {
    return 'Commit done. If it completes a feature or milestone, publish it with kap_report_event. If it embodies an architectural choice, record it with kap_pkg_write (rationale and alternatives rejected). Otherwise carry on.'
  }
  if (/\bgit\s+(?:(?:-c|-C)\s+\S+\s+|--?[\w-]+(?:=\S+)?\s+)*push\b/.test(command)) {
    return 'Pushed. The reporter workflow publishes an update on its own; use kap_report_event only to describe a milestone in your own words.'
  }
  return null
}

/** Build the whole brief for a directory (used by the hook and the MCP tool). */
export async function buildBrief(startDir, { token = process.env.GITHUB_TOKEN, fetchImpl } = {}) {
  const root = findProjectRoot(startDir)
  if (!root) return null
  const project = readProject(root)
  const repo = resolveRepo(root, project)
  const opts = { token, ...(fetchImpl ? { fetchImpl } : {}) }
  const [feedback, escalations] = await Promise.all([fetchFeedback(repo, opts), fetchEscalations(repo, opts)])
  feedback.escalations = escalations
  return { root, project, feedback, text: renderBrief(project, feedback) }
}
