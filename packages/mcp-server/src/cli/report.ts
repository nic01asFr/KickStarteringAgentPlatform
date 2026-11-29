/**
 * bigstarter report — publish a readable project update from git history.
 *
 * No API key: the text is built from commit subjects. In GitHub Actions the
 * update is committed and pushed (with rebase + retry); elsewhere it is only
 * written to .kap/updates/.
 *
 * Flags: --dry-run (print, write nothing)  --no-commit (write, do not commit)
 */

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildUpdate } from '../report-core.js'

function git(args: string[], cwd: string): string {
  return execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim()
}

function tryGit(args: string[], cwd: string): string {
  try {
    return git(args, cwd)
  } catch {
    return ''
  }
}

/** sha of the most recent published update (by its frontmatter date), if any. */
function lastReportedSha(updatesDir: string): string | null {
  if (!existsSync(updatesDir)) return null
  let best: { date: string; sha: string } | null = null
  for (const f of readdirSync(updatesDir).filter((n) => n.endsWith('.md'))) {
    const raw = readFileSync(join(updatesDir, f), 'utf8')
    const date = /^date:\s*"?([^"\n]+)"?/m.exec(raw)?.[1] ?? ''
    const sha = /^sha:\s*"?([0-9a-f]{7,40})"?/m.exec(raw)?.[1]
    if (sha && (!best || date > best.date)) best = { date, sha }
  }
  return best?.sha ?? null
}

/**
 * Commit subjects newer than the last update. The starting point is used only
 * when it is an ancestor of HEAD (a rewritten or shallow history would make
 * the range wrong); otherwise fall back to the 5 latest commits.
 */
function newSubjects(cwd: string, since: string | null): string[] {
  let usable = false
  if (since) {
    try {
      git(['merge-base', '--is-ancestor', since, 'HEAD'], cwd)
      usable = true
    } catch {
      usable = false
    }
  }
  const range = usable ? [`${since}..HEAD`] : ['-n', '5']
  return tryGit(['log', ...range, '--format=%s'], cwd).split('\n').filter(Boolean)
}

function commitAndPush(cwd: string, relPath: string, message: string): boolean {
  git(['config', 'user.name', 'github-actions[bot]'], cwd)
  git(['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com'], cwd)
  git(['add', relPath], cwd)
  if (!tryGit(['diff', '--cached', '--name-only'], cwd)) return false
  git(['commit', '-m', message], cwd)

  const branch = tryGit(['rev-parse', '--abbrev-ref', 'HEAD'], cwd)
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      git(['pull', '--rebase', 'origin', branch], cwd)
      git(['push', 'origin', `HEAD:${branch}`], cwd)
      return true
    } catch (err) {
      if (attempt === 3) throw err
    }
  }
  return false
}

function main(): void {
  const cwd = process.cwd()
  const args = process.argv.slice(3)
  const dryRun = args.includes('--dry-run')
  const noCommit = args.includes('--no-commit')

  if (!existsSync(join(cwd, '.kap', 'kap.json'))) {
    console.error('[bigstarter] No .kap/kap.json here. Run: npx bigstarter init')
    process.exit(1)
  }

  const updatesDir = join(cwd, '.kap', 'updates')
  const subjects = newSubjects(cwd, lastReportedSha(updatesDir))
  const sha = (process.env['GITHUB_SHA'] ?? tryGit(['rev-parse', 'HEAD'], cwd)).slice(0, 7)
  const branch =
    process.env['GITHUB_REF_NAME'] ?? (tryGit(['rev-parse', '--abbrev-ref', 'HEAD'], cwd) || 'main')

  const update = buildUpdate({
    branch,
    sha,
    eventType: process.env['GITHUB_EVENT_NAME'] ?? 'manual',
    subjects,
    now: new Date(),
  })

  if (!update.reportable) {
    console.log('[bigstarter] No new work since the last update, nothing to publish.')
    return
  }

  if (dryRun) {
    console.log(update.content)
    return
  }

  mkdirSync(updatesDir, { recursive: true })
  // Never overwrite a published update: disambiguate with the commit sha.
  const filename = existsSync(join(updatesDir, update.filename))
    ? update.filename.replace(/\.md$/, `-${sha}.md`)
    : update.filename
  const relPath = `.kap/updates/${filename}`
  writeFileSync(join(cwd, relPath), update.content, 'utf8')
  console.log(`[bigstarter] Written ${relPath}`)
  console.log(`[bigstarter] ${update.title}`)

  if (process.env['GITHUB_ACTIONS'] === 'true' && !noCommit) {
    const pushed = commitAndPush(cwd, relPath, 'chore: add project update [skip ci]')
    console.log(pushed ? '[bigstarter] Update committed and pushed.' : '[bigstarter] Nothing to commit.')
  }
}

try {
  main()
} catch (err) {
  console.error('[bigstarter] report failed:', (err as Error).message)
  process.exit(1)
}
