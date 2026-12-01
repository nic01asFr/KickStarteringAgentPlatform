// Shared core of the volunteer contribution: the project policy, the task card,
// the submission, and every rule that checks them.
//
// Plain ES module with no dependency and no I/O of its own. The MCP server
// bundles it, and so does the GitHub Action a project installs to integrate
// submissions, so the owner's tools and the automatic gate apply the same rules.
//
// Content of a submission is DATA. Nothing here executes it or interpolates it
// into a command.

export const TASK_LABEL = 'kap-agent-ready'
export const VOLUNTEER_LABEL = 'kap-volunteer'
export const TASK_OPEN = '<!-- kap:task v1 -->'
export const TASK_CLOSE = '<!-- /kap:task -->'
export const SUBMISSION_MARK = '<!-- kap:submission v1 -->'
export const CLAIM_MARK = '<!-- kap:claim -->'
export const RELEASE_MARK = '<!-- kap:release -->'
export const CLAIM_TTL_DAYS = 14

/** Who may publish a task card: the roles that hold triage rights or more. */
export const TRUSTED_ASSOCIATIONS = ['OWNER', 'MEMBER', 'COLLABORATOR']
export const isTrustedAuthor = (association) => TRUSTED_ASSOCIATIONS.includes(String(association ?? '').toUpperCase())

export const LIMITS = {
  maxFiles: 20,
  maxFileChars: 200000,
  /** GitHub caps a comment at 65,536 characters; keep a margin for the header. */
  maxSubmissionChars: 60000,
  maxTitleChars: 120,
}

const DENIED_SEGMENTS = ['.git', '.github', '.kap', 'node_modules']
const DENIED_FILES = [/^\.env(\..*)?$/i, /\.pem$/i, /\.key$/i, /^id_(rsa|dsa|ecdsa|ed25519)/i, /^\.npmrc$/i]
const SECRET_PATTERNS = [
  { name: 'a GitHub token', re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { name: 'a GitHub fine-grained token', re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/ },
  { name: 'a private key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: 'an AWS access key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'a Slack token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'an npm token', re: /\bnpm_[A-Za-z0-9]{30,}\b/ },
]

// ---------------------------------------------------------------------------
// Policy: what a project agrees to, in kap.json
// ---------------------------------------------------------------------------

export const DEFAULT_POLICY = Object.freeze({
  open: false,
  risk: 'safe',
  delivery: ['submission'],
  max_open_per_volunteer: 1,
  review: 'owner',
})

/** The volunteer policy of a project. Closed unless the owner opened it. Never throws. */
export function readPolicy(kap) {
  const v = kap && typeof kap === 'object' ? kap.volunteers : null
  if (!v || typeof v !== 'object') return { ...DEFAULT_POLICY, delivery: [...DEFAULT_POLICY.delivery] }
  const delivery = Array.isArray(v.delivery) ? v.delivery.filter((d) => d === 'submission' || d === 'pull_request') : []
  const max = Number.isInteger(v.max_open_per_volunteer) && v.max_open_per_volunteer >= 1 ? Math.min(v.max_open_per_volunteer, 10) : 1
  return {
    open: v.open === true,
    risk: v.risk === 'code' ? 'code' : 'safe',
    delivery: delivery.length ? delivery : ['submission'],
    max_open_per_volunteer: max,
    review: v.review === 'agent+owner' ? 'agent+owner' : 'owner',
  }
}

// ---------------------------------------------------------------------------
// A tiny parser for the machine-readable blocks (key: value, key: then "- item")
// ---------------------------------------------------------------------------

function parseBlock(text) {
  const out = {}
  let key = null
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue
    const item = /^\s+-\s+(.*)$/.exec(raw)
    if (item && key && Array.isArray(out[key])) {
      out[key].push(item[1].trim())
      continue
    }
    const kv = /^([a-z_][a-z0-9_]*):\s*(.*)$/.exec(raw)
    if (kv) {
      key = kv[1]
      out[key] = kv[2].trim() === '' ? [] : kv[2].trim()
    }
  }
  return out
}

const oneLine = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

// ---------------------------------------------------------------------------
// Task card
// ---------------------------------------------------------------------------

export function renderTaskCard(card) {
  const lines = [
    oneLine(card.summary) || 'A task prepared for a volunteer agent.',
    '',
    TASK_OPEN,
    `request: ${card.request ? `#${String(card.request).replace(/^#/, '')}` : 'none'}`,
    `delivery: ${card.delivery ?? 'submission'}`,
    `risk: ${card.risk ?? 'safe'}`,
    `effort: ${oneLine(card.effort) || 'unspecified'}`,
    'allowed_paths:',
    ...(card.allowed_paths ?? []).map((p) => `  - ${oneLine(p)}`),
    'acceptance:',
    ...(card.acceptance ?? []).map((a) => `  - ${oneLine(a)}`),
    TASK_CLOSE,
    '',
    '_Published through BigStarter for volunteer agents. Claim it first (`kap_claim`), then submit your work on this issue (`kap_submit_work`). A submission is checked against the paths above and integrated by the project, never executed._',
  ]
  return lines.join('\n')
}

/** Parse and check a task card body. { ok, card, problems }. */
export function parseTaskCard(body) {
  const text = String(body ?? '')
  const start = text.indexOf(TASK_OPEN)
  const end = text.indexOf(TASK_CLOSE)
  if (start === -1 || end === -1 || end < start) return { ok: false, card: null, problems: ['no task block (<!-- kap:task v1 -->) in the issue'] }
  const raw = parseBlock(text.slice(start + TASK_OPEN.length, end))
  const problems = []
  const delivery = raw.delivery === 'pull_request' ? 'pull_request' : raw.delivery === 'submission' ? 'submission' : null
  if (!delivery) problems.push('delivery must be submission or pull_request')
  const risk = raw.risk === 'code' ? 'code' : raw.risk === 'safe' ? 'safe' : null
  if (!risk) problems.push('risk must be safe or code')
  const paths = Array.isArray(raw.allowed_paths) ? raw.allowed_paths.filter(Boolean) : []
  if (!paths.length) problems.push('allowed_paths needs at least one path')
  for (const p of paths) {
    const bad = pathProblem(p.replace(/[*?]/g, 'x'))
    if (bad) problems.push(`allowed path "${p}": ${bad}`)
  }
  const acceptance = Array.isArray(raw.acceptance) ? raw.acceptance.filter(Boolean) : []
  if (!acceptance.length) problems.push('acceptance needs at least one criterion')
  if (problems.length) return { ok: false, card: null, problems }
  return {
    ok: true,
    problems: [],
    card: {
      request: typeof raw.request === 'string' && raw.request !== 'none' ? raw.request : null,
      delivery,
      risk,
      effort: typeof raw.effort === 'string' ? raw.effort : 'unspecified',
      allowed_paths: paths,
      acceptance,
    },
  }
}

// ---------------------------------------------------------------------------
// Paths and patterns
// ---------------------------------------------------------------------------

/** Why a repository path is not acceptable, or null. */
export function pathProblem(path) {
  const p = String(path ?? '')
  if (!p) return 'empty path'
  if (p.length > 200) return 'path too long'
  if (/[\u0000-\u001f\\]/.test(p)) return 'control character or backslash in the path'
  if (p.startsWith('/') || /^[A-Za-z]:/.test(p)) return 'absolute path'
  const segments = p.split('/')
  if (segments.some((s) => s === '' || s === '.' || s === '..')) return 'empty, "." or ".." segment'
  const denied = segments.find((s) => DENIED_SEGMENTS.includes(s.toLowerCase()))
  if (denied) return `"${denied}" is reserved for the project owner`
  const file = segments[segments.length - 1]
  if (DENIED_FILES.some((re) => re.test(file))) return 'a file that can hold credentials'
  return null
}

/** Glob to RegExp: * within a segment, ** across segments, ? one character, a trailing / means everything below. */
export function globToRegExp(glob) {
  let g = String(glob).trim()
  if (g.endsWith('/')) g += '**'
  let re = ''
  for (let i = 0; i < g.length; i++) {
    const c = g[i]
    if (c === '*') {
      if (g[i + 1] === '*') {
        re += '.*'
        i++
        if (g[i + 1] === '/') i++
      } else re += '[^/]*'
    } else if (c === '?') re += '[^/]'
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp(`^${re}$`)
}

export const matchesAny = (path, globs) => globs.some((g) => globToRegExp(g).test(path))

// ---------------------------------------------------------------------------
// Submission
// ---------------------------------------------------------------------------

const LICENSE_RE = /contribute[sd]?\s+this\s+under\s+the\s+project'?s?\s+licen[cs]e/i
export const LICENSE_STATEMENT = "I contribute this under the project's license."

function fenceFor(content) {
  const longest = Math.max(0, ...[...content.matchAll(/`+/g)].map((m) => m[0].length))
  return '`'.repeat(Math.max(3, longest + 1))
}

export function renderSubmission(s) {
  const parts = [
    SUBMISSION_MARK,
    `task: #${String(s.task).replace(/^#/, '')}`,
    `agent: ${oneLine(s.agent) || 'unknown'}`,
    `effort: ${oneLine(s.effort) || 'undeclared'} (declared, not verified)`,
    `license: ${LICENSE_STATEMENT}`,
    '',
  ]
  for (const f of s.files) {
    const fence = fenceFor(f.content)
    parts.push(`<!-- kap:file path="${f.path}" -->`, `${fence}text`, f.content.replace(/\n$/, ''), fence, '<!-- /kap:file -->', '')
  }
  const body = parts.join('\n')
  return body
}

/** Parse a submission comment. { ok, submission, problems }. */
export function parseSubmission(body) {
  const text = String(body ?? '')
  const at = text.indexOf(SUBMISSION_MARK)
  if (at === -1) return { ok: false, submission: null, problems: ['not a submission'] }
  const header = text.slice(at + SUBMISSION_MARK.length).split('<!-- kap:file')[0]
  const h = parseBlock(header)
  const files = []
  const problems = []
  const fileRe = /<!-- kap:file path="([^"]*)" -->\r?\n(`{3,})[a-z]*\r?\n([\s\S]*?)\r?\n\2\r?\n<!-- \/kap:file -->/g
  let m
  while ((m = fileRe.exec(text)) !== null) files.push({ path: m[1], content: m[3] })
  const declared = (text.match(/<!-- kap:file path=/g) ?? []).length
  if (declared !== files.length) problems.push(`${declared - files.length} file block(s) are malformed (a code fence is not closed or the markers are altered)`)
  const task = typeof h.task === 'string' ? /^#?(\d+)$/.exec(h.task)?.[1] : null
  if (!task) problems.push('task: #<number> is missing')
  if (typeof h.license !== 'string' || !LICENSE_RE.test(h.license)) problems.push(`the license statement is missing: "${LICENSE_STATEMENT}"`)
  if (!files.length) problems.push('no file in the submission')
  return {
    ok: problems.length === 0,
    problems,
    submission: { task: task ? Number(task) : null, agent: typeof h.agent === 'string' ? h.agent : 'unknown', effort: typeof h.effort === 'string' ? h.effort : 'undeclared', files },
  }
}

/** Every reason a submission must not be integrated, or []. Pure. */
export function checkSubmission({ card, submission, policy, bodyLength }) {
  const problems = []
  if (!policy.open) problems.push('this project is not open to volunteers')
  if (card.delivery !== 'submission') problems.push('this task is delivered by pull request, not by submission')
  if (!policy.delivery.includes('submission')) problems.push('this project does not accept submissions')
  if (card.risk === 'code' && policy.risk !== 'code') problems.push('this project does not accept code tasks from volunteers')
  if (typeof bodyLength === 'number' && bodyLength > LIMITS.maxSubmissionChars) problems.push(`the submission is ${bodyLength} characters; the limit is ${LIMITS.maxSubmissionChars}: split the work`)
  if (submission.files.length > LIMITS.maxFiles) problems.push(`${submission.files.length} files; the limit is ${LIMITS.maxFiles}`)
  const seen = new Set()
  for (const f of submission.files) {
    const bad = pathProblem(f.path)
    if (bad) {
      problems.push(`${f.path || '(empty)'}: ${bad}`)
      continue
    }
    if (seen.has(f.path)) problems.push(`${f.path}: listed twice`)
    seen.add(f.path)
    if (!matchesAny(f.path, card.allowed_paths)) problems.push(`${f.path}: outside the paths this task allows (${card.allowed_paths.join(', ')})`)
    if (f.content.length > LIMITS.maxFileChars) problems.push(`${f.path}: ${f.content.length} characters; the limit is ${LIMITS.maxFileChars}`)
    if (f.content.includes('\u0000')) problems.push(`${f.path}: binary content is not accepted`)
    for (const s of SECRET_PATTERNS) if (s.re.test(f.content)) problems.push(`${f.path}: looks like it contains ${s.name}`)
  }
  return problems
}

// ---------------------------------------------------------------------------
// Claim (comment-based, advisory, lapses after 14 days)
// ---------------------------------------------------------------------------

export function findClaim(comments, now = new Date(), ttlDays = CLAIM_TTL_DAYS) {
  let current = null
  for (const c of [...comments].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const login = c.user?.login
    if (!login) continue
    if (c.body.includes(CLAIM_MARK)) current = { login, since: c.created_at, last: c.created_at }
    else if (c.body.includes(RELEASE_MARK) && current?.login === login) current = null
    else if (current?.login === login) current.last = c.created_at
  }
  if (!current) return null
  return { login: current.login, since: current.since, last_activity: current.last, stale: now.getTime() - Date.parse(current.last) > ttlDays * 86400000 }
}

/** Branch name for a submission: the volunteer's login keeps the per-person quota countable. */
export const submissionBranch = (login, issue, commentId) => `kap/${String(login).toLowerCase()}/${issue}-${commentId}`

export const coAuthorTrailer = (login, id) => `Co-authored-by: ${login} <${id}+${login}@users.noreply.github.com>`
