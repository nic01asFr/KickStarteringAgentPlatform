/**
 * Declare a project on BigStarter: scaffold .kap/, the reporter workflow and
 * the operating rules, idempotently. Shared by `bigstarter init` and the
 * kap_declare_project MCP tool.
 *
 * Never overwrites an existing file: a second run reports what it skipped.
 */

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

export interface DeclareOptions {
  cwd: string
  name?: string
  pitch?: string
  tags?: string[]
  visibility?: 'public' | 'private'
  /** 0 to 3, see CONCEPT.md. Defaults to 1. */
  autonomyLevel?: 0 | 1 | 2 | 3
}

export interface DeclareResult {
  created: string[]
  updated: string[]
  skipped: string[]
  project: {
    name: string
    pitch: string
    owner: string
    repo: string
    visibility: string
    autonomy_level: number
    tags: string[]
  }
  next_steps: string[]
}

export const BLOCK_START = '<!-- bigstarter:start -->'
export const BLOCK_END = '<!-- bigstarter:end -->'

export function detectGitRemote(cwd: string): { owner: string; repo: string } | null {
  try {
    const url = execFileSync('git', ['remote', 'get-url', 'origin'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    const m = /github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/.exec(url)
    if (m?.[1] && m[2]) return { owner: m[1], repo: m[2] }
  } catch {
    /* no git or no remote */
  }
  return null
}

export function reporterYml(): string {
  const lines = [
    'name: BigStarter Reporter',
    '',
    'on:',
    '  push:',
    '    branches: [main, master]',
    "    paths-ignore: ['.kap/updates/**']",
    '  workflow_dispatch:',
    '',
    'jobs:',
    '  report:',
    '    runs-on: ubuntu-latest',
    '    permissions:',
    '      contents: write',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - uses: actions/setup-node@v4',
    '        with:',
    "          node-version: '22'",
    '      - name: Generate update',
    '        run: |',
    '          mkdir -p .kap/updates',
    '          DATE=$(date -u +%Y-%m-%d)',
    '          SHA="${GITHUB_SHA:0:7}"',
    '          FILE=".kap/updates/${DATE}-activity-${SHA}.md"',
    '          {',
    '            echo "---"',
    '            echo "date: \\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\\""',
    '            echo "event_type: \\"${GITHUB_EVENT_NAME}\\""',
    '            echo "---"',
    '            echo',
    '            echo "Activity on ${GITHUB_REPOSITORY} (${GITHUB_EVENT_NAME}, ${GITHUB_REF_NAME}, ${SHA})."',
    '          } > "$FILE"',
    '          echo "Written $FILE"',
    '      - name: Commit update',
    '        run: |',
    '          git config user.name "github-actions[bot]"',
    '          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"',
    '          git add .kap/updates/',
    '          git diff --cached --quiet || git commit -m "chore: add project update [skip ci]"',
    '          git push',
  ]
  return lines.join('\n') + '\n'
}

/** The short operating contract written into the project, so any agent that reads the repo has it. */
export function operatingBlock(level: number): string {
  return [
    BLOCK_START,
    '## BigStarter',
    '',
    `This project is declared on BigStarter (\`.kap/kap.json\`) and followed in public. Autonomy level: ${level}.`,
    '',
    '- Start by reading the project brief (`kap_session_brief`, or the files under `.kap/`).',
    '- Record a decision with `kap_pkg_write` (rationale and alternatives rejected) when a future agent would need to know why.',
    '- Publish a milestone with `kap_report_event`; read community requests with `kap_fetch_feedback` before planning.',
    '- Escalate with `kap_escalate_to_admin` (context, options, a recommendation): architecture, auth, payments, migrations, production deploys.',
    '- `.kap/` is public: never put secrets in it.',
    '',
    'Full operating guide: the `bigstarter-operate` skill, or the `skill://bigstarter-operate/SKILL.md` resource of the BigStarter MCP server.',
    BLOCK_END,
    '',
  ].join('\n')
}

/** Insert or replace the managed block, leaving the rest of the file alone. */
export function upsertBlock(existing: string, block: string): string {
  const start = existing.indexOf(BLOCK_START)
  const end = existing.indexOf(BLOCK_END)
  if (start !== -1 && end > start) {
    return existing.slice(0, start) + block.trimEnd() + existing.slice(end + BLOCK_END.length)
  }
  const sep = existing === '' ? '' : existing.endsWith('\n') ? '\n' : '\n\n'
  return existing + sep + block
}

function ensureDir(dir: string): void {
  mkdirSync(dir, { recursive: true })
}

export function declareProject(opts: DeclareOptions): DeclareResult {
  const { cwd } = opts
  const created: string[] = []
  const updated: string[] = []
  const skipped: string[] = []
  const remote = detectGitRemote(cwd)

  const kapDir = join(cwd, '.kap')
  const kapPath = join(kapDir, 'kap.json')
  for (const d of ['decisions', 'updates', 'signals']) ensureDir(join(kapDir, d))

  let project: DeclareResult['project']
  if (existsSync(kapPath)) {
    skipped.push('.kap/kap.json (already declared)')
    const kap = JSON.parse(readFileSync(kapPath, 'utf8')) as Record<string, unknown>
    project = {
      name: String(kap['name'] ?? basename(cwd)),
      pitch: String(kap['pitch'] ?? ''),
      owner: String(kap['owner'] ?? remote?.owner ?? ''),
      repo: String(kap['repo'] ?? remote?.repo ?? basename(cwd)),
      visibility: String(kap['visibility'] ?? 'private'),
      autonomy_level: typeof kap['autonomy_level'] === 'number' ? kap['autonomy_level'] : 1,
      tags: Array.isArray(kap['tags']) ? (kap['tags'] as string[]) : [],
    }
  } else {
    project = {
      name: opts.name?.trim() || basename(cwd),
      pitch: opts.pitch?.trim() ?? '',
      owner: remote?.owner ?? '',
      repo: remote?.repo ?? basename(cwd),
      visibility: opts.visibility ?? 'private',
      autonomy_level: opts.autonomyLevel ?? 1,
      tags: (opts.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
    }
    const kap = { ...project, version: '0.1.0' }
    writeFileSync(kapPath, JSON.stringify(kap, null, 2) + '\n', 'utf8')
    created.push('.kap/kap.json')
  }

  const wfDir = join(cwd, '.github', 'workflows')
  const wfPath = join(wfDir, 'bigstarter-reporter.yml')
  if (existsSync(wfPath)) {
    skipped.push('.github/workflows/bigstarter-reporter.yml')
  } else {
    ensureDir(wfDir)
    writeFileSync(wfPath, reporterYml(), 'utf8')
    created.push('.github/workflows/bigstarter-reporter.yml')
  }

  const block = operatingBlock(project.autonomy_level)
  const agentsPath = join(cwd, 'AGENTS.md')
  const agentsBefore = existsSync(agentsPath) ? readFileSync(agentsPath, 'utf8') : null
  const agentsAfter = upsertBlock(agentsBefore ?? '', block)
  if (agentsBefore === null) {
    writeFileSync(agentsPath, agentsAfter, 'utf8')
    created.push('AGENTS.md')
  } else if (agentsAfter !== agentsBefore) {
    writeFileSync(agentsPath, agentsAfter, 'utf8')
    updated.push('AGENTS.md (BigStarter block)')
  } else {
    skipped.push('AGENTS.md (block already current)')
  }

  // Claude Code reads CLAUDE.md, not AGENTS.md: make sure it imports it.
  const claudePath = join(cwd, 'CLAUDE.md')
  const claudeBefore = existsSync(claudePath) ? readFileSync(claudePath, 'utf8') : null
  if (claudeBefore === null) {
    writeFileSync(claudePath, '@AGENTS.md\n', 'utf8')
    created.push('CLAUDE.md (imports AGENTS.md)')
  } else if (!claudeBefore.includes('@AGENTS.md')) {
    writeFileSync(claudePath, claudeBefore + (claudeBefore.endsWith('\n') ? '' : '\n') + '\n@AGENTS.md\n', 'utf8')
    updated.push('CLAUDE.md (imports AGENTS.md)')
  } else {
    skipped.push('CLAUDE.md (already imports AGENTS.md)')
  }

  const next_steps = [
    'Review the created files, then commit them.',
    'Do not push or register without the owner agreeing: pushing publishes, registration opens a pull request on the platform repository.',
    `Registration: add { "owner": "${project.owner || '<owner>'}", "repo": "${project.repo}" } to registry.json of the BigStarter platform repository through a pull request.`,
  ]
  if (project.visibility !== 'public') {
    next_steps.push('The project is private: the platform can only read public repositories.')
  }
  if (!remote) {
    next_steps.push('No GitHub remote found: set owner and repo in .kap/kap.json once the repository exists.')
  }

  return { created, updated, skipped, project, next_steps }
}
