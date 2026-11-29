/**
 * Build a readable project update from git history (no LLM, no API key).
 * Pure functions: the CLI (cli/report.ts) does the I/O.
 */

export interface UpdateInput {
  branch: string
  sha: string
  eventType: string
  /** Commit subjects, newest first. */
  subjects: string[]
  now: Date
}

export interface BuiltUpdate {
  /** False when there is no new work (only bot commits, or nothing). */
  reportable: boolean
  title: string
  summary: string
  filename: string
  content: string
}

const CONVENTIONAL = /^(feat|fix|chore|docs|refactor|test|style|build|ci|perf)(\([^)]*\))?!?:\s*/i
const MERGE_PR = /^Merge pull request #(\d+) from \S+/i
const NOISE = /^(chore: add project update|bigstarter:)/i

export function slugify(s: string, max = 48): string {
  return (
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, max)
      .replace(/-+$/, '') || 'update'
  )
}

function kind(subject: string): 'feat' | 'fix' | 'other' {
  const m = CONVENTIONAL.exec(subject)
  if (!m) return 'other'
  const k = m[1]!.toLowerCase()
  return k === 'feat' ? 'feat' : k === 'fix' ? 'fix' : 'other'
}

function clean(subject: string): string {
  const s = subject.replace(CONVENTIONAL, '').trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Remove characters that would break the simple frontmatter reader. */
function fm(value: string): string {
  return value.replace(/["\r\n]+/g, ' ').replace(/\s+/g, ' ').trim()
}

export function buildUpdate(input: UpdateInput): BuiltUpdate {
  const meaningful = input.subjects.filter((s) => s.trim() && !NOISE.test(s) && !MERGE_PR.test(s))
  const merges = input.subjects.filter((s) => MERGE_PR.test(s))

  const lead =
    meaningful.find((s) => kind(s) === 'feat') ??
    meaningful.find((s) => kind(s) === 'fix') ??
    meaningful[0]

  let title: string
  if (lead) {
    title = clean(lead)
  } else if (merges[0]) {
    const m = MERGE_PR.exec(merges[0])!
    title = `Merged pull request #${m[1]}`
  } else {
    title = `Activity on ${input.branch}`
  }

  const others = meaningful.filter((s) => s !== lead).map(clean)
  const parts = [`${title}.`]
  if (others.length > 0) {
    parts.push(`Also: ${others.slice(0, 3).join('; ')}.`)
  }
  if (merges.length > 0) {
    parts.push(`${merges.length} pull request${merges.length > 1 ? 's' : ''} merged.`)
  }
  const summary = parts.join(' ').slice(0, 400)

  const date = input.now.toISOString().slice(0, 10)
  const filename = `${date}-${slugify(title)}.md`
  const content = [
    '---',
    `title: "${fm(title).slice(0, 90)}"`,
    `summary: "${fm(summary)}"`,
    `date: "${input.now.toISOString()}"`,
    `event_type: "${fm(input.eventType)}"`,
    `branch: "${fm(input.branch)}"`,
    `sha: "${fm(input.sha)}"`,
    '---',
    '',
    summary,
    '',
  ].join('\n')

  return {
    reportable: meaningful.length > 0 || merges.length > 0,
    title,
    summary,
    filename,
    content,
  }
}
