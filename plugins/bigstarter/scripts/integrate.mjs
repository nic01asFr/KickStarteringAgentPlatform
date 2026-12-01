// BigStarter: integrate a volunteer's submission into the repository.
//
// Runs in the project's own GitHub Action, on an issue comment. It is the only
// writer: the volunteer's agent never touches the repository, it leaves a
// submission as a comment on a task card, and this script checks it against the
// card and the project policy, then opens a pull request with the files as data.
// Nothing in a submission is executed or interpolated into a command.
//
// No dependency. Installed by `kap_open_to_volunteers` next to volunteer-core.mjs.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import {
  SUBMISSION_MARK, TASK_LABEL, VOLUNTEER_LABEL, checkSubmission, coAuthorTrailer, findClaim, isTrustedAuthor, parseSubmission,
  parseTaskCard, readPolicy, submissionBranch,
} from './volunteer-core.mjs'

const BOT = { name: 'github-actions[bot]', email: '41898282+github-actions[bot]@users.noreply.github.com' }

/** Integrate one submission. Returns { outcome, ... }; replies on the issue when it refuses. */
export async function integrate({ event, api, now = new Date() }) {
  const comment = event.comment
  const issue = event.issue
  const repo = event.repository?.full_name
  if (event.action !== 'created' || !comment?.body?.includes(SUBMISSION_MARK) || !issue || !repo) return { outcome: 'skipped', reason: 'not a submission' }
  if (issue.pull_request) return { outcome: 'skipped', reason: 'a comment on a pull request' }
  const labels = (issue.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name))
  if (!labels.includes(TASK_LABEL)) return { outcome: 'skipped', reason: 'not a task card' }

  const login = comment.user?.login
  const reply = (text) => api('POST', `/repos/${repo}/issues/${issue.number}/comments`, { body: text })
  const refuse = async (lines) => {
    await reply([`Submission from @${login} not integrated:`, '', ...lines.map((l) => `- ${l}`), '', 'Nothing was changed in the repository. Fix the points above and submit again.'].join('\n'))
    return { outcome: 'refused', problems: lines }
  }

  if (!isTrustedAuthor(issue.author_association)) {
    await reply('This issue carries the task label but was not published by a maintainer, so it is not treated as a task and the submission is ignored.')
    return { outcome: 'refused', problems: ['task not published by a maintainer'] }
  }
  if (issue.state !== 'open') return refuse(['this task is closed'])

  const parsedCard = parseTaskCard(issue.body)
  if (!parsedCard.ok) return refuse(parsedCard.problems.map((p) => `the task card is invalid: ${p}`))

  const branchName = event.repository.default_branch ?? 'main'
  const kapFile = await api('GET', `/repos/${repo}/contents/.kap/kap.json?ref=${encodeURIComponent(branchName)}`)
  let kap = {}
  if (kapFile.status === 200) {
    try {
      kap = JSON.parse(Buffer.from(kapFile.json.content, 'base64').toString('utf8'))
    } catch {
      kap = {}
    }
  }
  const policy = readPolicy(kap)

  // Only the holder of the claim may submit: no drive-by submissions.
  const comments = []
  for (let page = 1; page <= 5; page++) {
    const res = await api('GET', `/repos/${repo}/issues/${issue.number}/comments?per_page=100&page=${page}`)
    if (res.status !== 200) break
    comments.push(...res.json)
    if (res.json.length < 100) break
  }
  const claim = findClaim(comments, now)
  if (!claim) return refuse(['claim the task first (kap_claim): nobody holds it'])
  if (claim.login !== login) return refuse([`the task is claimed by @${claim.login}, not by you`])
  if (claim.stale) return refuse(['your claim lapsed after 14 days without activity: claim the task again'])

  const parsed = parseSubmission(comment.body)
  if (!parsed.ok) return refuse(parsed.problems)
  if (parsed.submission.task !== issue.number) return refuse([`the submission is for #${parsed.submission.task} but was left on #${issue.number}`])

  const problems = checkSubmission({ card: parsedCard.card, submission: parsed.submission, policy, bodyLength: comment.body.length })
  if (problems.length) return refuse(problems)

  // One open submission per volunteer (the policy sets how many).
  const open = await api('GET', `/repos/${repo}/pulls?state=open&per_page=100`)
  if (open.status === 200) {
    const mine = open.json.filter((p) => String(p.head?.ref ?? '').startsWith(`kap/${String(login).toLowerCase()}/`))
    if (mine.length >= policy.max_open_per_volunteer) {
      return refuse([`you already have ${mine.length} submission(s) awaiting review (the limit is ${policy.max_open_per_volunteer}): wait for a decision first`])
    }
  }

  const branch = submissionBranch(login, issue.number, comment.id)
  if ((await api('GET', `/repos/${repo}/git/ref/heads/${branch}`)).status === 200) return { outcome: 'skipped', reason: 'already integrated' }

  const base = await api('GET', `/repos/${repo}/git/ref/heads/${branchName}`)
  if (base.status !== 200) throw new Error(`cannot read the ${branchName} branch (${base.status})`)
  const baseSha = base.json.object.sha
  const baseCommit = await api('GET', `/repos/${repo}/git/commits/${baseSha}`)
  const tree = await api('POST', `/repos/${repo}/git/trees`, {
    base_tree: baseCommit.json.tree.sha,
    tree: parsed.submission.files.map((f) => ({ path: f.path, mode: '100644', type: 'blob', content: f.content.endsWith('\n') ? f.content : `${f.content}\n` })),
  })
  if (tree.status !== 201) throw new Error(`cannot create the tree (${tree.status})`)

  const message = [
    issue.title,
    '',
    `Task: #${issue.number}`,
    `Submitted by @${login}'s agent (${parsed.submission.agent}); effort ${parsed.submission.effort}.`,
    '',
    coAuthorTrailer(login, comment.user.id),
  ].join('\n')
  const commit = await api('POST', `/repos/${repo}/git/commits`, { message, tree: tree.json.sha, parents: [baseSha], author: BOT, committer: BOT })
  if (commit.status !== 201) throw new Error(`cannot create the commit (${commit.status})`)
  const ref = await api('POST', `/repos/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha: commit.json.sha })
  if (ref.status !== 201) throw new Error(`cannot create the branch (${ref.status})`)

  const body = [
    `Integrates the submission of @${login} on #${issue.number}.`,
    '',
    '| | |',
    '|---|---|',
    `| Task | #${issue.number} |`,
    `| Agent | ${parsed.submission.agent} |`,
    `| Effort | ${parsed.submission.effort} (declared, not verified) |`,
    `| Files | ${parsed.submission.files.map((f) => `\`${f.path}\``).join(', ')} |`,
    '',
    '**Checked automatically**: every file is inside the paths of the task, none is reserved or looks like a credential, the sizes are within the limits, and the contributor holds the claim and declared the license.',
    '',
    '**Still to do, by a person or a reviewing agent**: read the content, and check it against the acceptance criteria:',
    ...parsedCard.card.acceptance.map((a) => `- [ ] ${a}`),
    '',
    '_This pull request was opened by a GitHub Action with the repository token: GitHub does not run the other workflows on such a pull request. Close and reopen it to run the checks._',
  ].join('\n')
  const pr = await api('POST', `/repos/${repo}/pulls`, { title: `[volunteer] ${issue.title}`, head: branch, base: branchName, body })
  if (pr.status !== 201) {
    // Leave nothing half done: without this the branch would make every retry look "already integrated".
    await api('DELETE', `/repos/${repo}/git/refs/heads/${branch}`)
    if (pr.status === 403) {
      await reply(
        `Submission from @${login} checked, but this repository does not allow GitHub Actions to open pull requests. A maintainer must enable ` +
          '"Allow GitHub Actions to create and approve pull requests" in Settings > Actions > General, then you can submit again. Nothing was changed in the repository.',
      )
    }
    throw new Error(`cannot open the pull request (${pr.status})`)
  }
  await api('POST', `/repos/${repo}/issues/${pr.json.number}/labels`, { labels: [VOLUNTEER_LABEL] })
  await reply(`Submission from @${login} checked and integrated as #${pr.json.number}. A maintainer will review it against the acceptance criteria.`)
  return { outcome: 'integrated', pr: pr.json.number, branch }
}

/** The real API: GITHUB_TOKEN, plain fetch. */
export function githubApi(token, fetchImpl = fetch) {
  return async (method, path, body) => {
    const res = await fetchImpl(`https://api.github.com${path}`, {
      method,
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'bigstarter-integrate', 'X-GitHub-Api-Version': '2022-11-28' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    let json = null
    try {
      json = await res.json()
    } catch {
      /* no body */
    }
    return { status: res.status, json }
  }
}

async function main() {
  const token = process.env.GITHUB_TOKEN
  const path = process.env.GITHUB_EVENT_PATH
  if (!token || !path) throw new Error('GITHUB_TOKEN and GITHUB_EVENT_PATH are required')
  const event = JSON.parse(readFileSync(path, 'utf8'))
  const result = await integrate({ event, api: githubApi(token) })
  console.log(`[bigstarter] ${result.outcome}${result.pr ? ` #${result.pr}` : ''}${result.reason ? `: ${result.reason}` : ''}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`[bigstarter] failed: ${err.message}`)
    process.exit(1)
  })
}
