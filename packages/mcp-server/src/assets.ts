/**
 * Bundled plugin assets: the skills and the shared brief module.
 *
 * They live in plugins/bigstarter/ (single source, also used by the Claude
 * Code plugin) and are copied next to the build output by
 * scripts/bundle-plugin-assets.mjs. They are located from the entry script
 * rather than import.meta.url, so this also works in the esbuild CJS bundle of
 * the HTTP image. When they are absent every consumer degrades: no skill
 * resources, and the brief tool says so.
 */

import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

function candidateDirs(): string[] {
  const dirs: string[] = []
  if (process.env['BIGSTARTER_ASSETS']) dirs.push(process.env['BIGSTARTER_ASSETS'])
  try {
    const entry = realpathSync(process.argv[1] ?? '')
    dirs.push(dirname(entry), join(dirname(entry), '..'))
  } catch {
    /* no entry script */
  }
  return dirs
}

export function skillsDir(): string | null {
  return candidateDirs().map((d) => join(d, 'skills')).find((d) => existsSync(d) && statSync(d).isDirectory()) ?? null
}

export interface SkillFile {
  /** Path relative to the skills root, with forward slashes: "bigstarter-operate/SKILL.md". */
  path: string
  abs: string
}

export function listSkillFiles(): SkillFile[] {
  const root = skillsDir()
  if (!root) return []
  const out: SkillFile[] = []
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir).sort()) {
      const abs = join(dir, name)
      if (statSync(abs).isDirectory()) walk(abs)
      else out.push({ path: relative(root, abs).split(sep).join('/'), abs })
    }
  }
  walk(root)
  return out
}

export function readSkillFile(abs: string): string {
  return readFileSync(abs, 'utf8')
}

/** The skill's name and description, from the SKILL.md frontmatter. */
export function skillMeta(raw: string): { name: string; description: string } {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(raw)?.[1] ?? ''
  const get = (k: string): string => new RegExp(`^${k}:\\s*(.*)$`, 'm').exec(fm)?.[1]?.trim() ?? ''
  return { name: get('name'), description: get('description') }
}

export interface BriefResult {
  root: string
  project: { name: string; level: number }
  feedback: { items: unknown[]; error?: string }
  text: string
}
interface BriefCore {
  buildBrief: (startDir: string, opts?: { token?: string }) => Promise<BriefResult | null>
}

let core: Promise<BriefCore | null> | null = null

/** Load the shared brief module, or null when the assets were not bundled. */
export function loadBriefCore(): Promise<BriefCore | null> {
  core ??= (async () => {
    const file = candidateDirs().map((d) => join(d, 'brief-core.mjs')).find((f) => existsSync(f))
    if (!file) return null
    return (await import(pathToFileURL(file).href)) as BriefCore
  })()
  return core
}

// ---------------------------------------------------------------------------
// The volunteer core, shared with the GitHub Action a project installs.
// ---------------------------------------------------------------------------

export interface Card {
  request: string | null
  delivery: 'submission' | 'pull_request'
  risk: 'safe' | 'code'
  effort: string
  allowed_paths: string[]
  acceptance: string[]
}
export interface Policy {
  open: boolean
  risk: 'safe' | 'code'
  delivery: Array<'submission' | 'pull_request'>
  max_open_per_volunteer: number
  review: 'owner' | 'agent+owner'
}
export interface ClaimInfo {
  login: string
  since: string
  last_activity: string
  stale: boolean
}
export interface VolunteerCore {
  TASK_LABEL: string
  VOLUNTEER_LABEL: string
  LICENSE_STATEMENT: string
  LIMITS: { maxFiles: number; maxFileChars: number; maxSubmissionChars: number; maxTitleChars: number }
  isTrustedAuthor: (association: unknown) => boolean
  readPolicy: (kap: unknown) => Policy
  renderTaskCard: (card: { summary: string; request?: string | null; delivery?: string; risk?: string; effort?: string; allowed_paths: string[]; acceptance: string[] }) => string
  parseTaskCard: (body: string) => { ok: boolean; card: Card | null; problems: string[] }
  renderSubmission: (s: { task: number; agent: string; effort: string; files: Array<{ path: string; content: string }> }) => string
  parseSubmission: (body: string) => { ok: boolean; problems: string[]; submission: { task: number | null; agent: string; effort: string; files: Array<{ path: string; content: string }> } }
  checkSubmission: (a: { card: Card; submission: { files: Array<{ path: string; content: string }> }; policy: Policy; bodyLength?: number }) => string[]
  pathProblem: (path: string) => string | null
  findClaim: (comments: Array<{ body: string; created_at: string; user: { login: string } | null }>, now?: Date) => ClaimInfo | null
  CLAIM_MARK: string
}

let volunteerCore: Promise<VolunteerCore | null> | null = null

/** Load volunteer-core.mjs as bundled next to the build, or null when the assets are missing. */
export function loadVolunteerCore(): Promise<VolunteerCore | null> {
  volunteerCore ??= (async () => {
    const file = candidateDirs().map((d) => join(d, 'volunteer-core.mjs')).find((f) => existsSync(f))
    if (!file) return null
    return (await import(pathToFileURL(file).href)) as VolunteerCore
  })()
  return volunteerCore
}

/** Absolute path of a bundled asset file (to install it into a project), or null. */
export function assetFile(name: string): string | null {
  return candidateDirs().map((d) => join(d, name)).find((f) => existsSync(f)) ?? null
}
