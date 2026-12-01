/**
 * Build-time aggregation shared by every machine-facing surface
 * (llms.txt, JSON API, markdown twins, sitemap, WebMCP data).
 * One pass over GitHub per build, memoised.
 */

import { getProjectDecisions, getProjectSignals, getProjectUpdates, getProjectVolunteers, searchProjects } from './github'
import type { IndexProject, SiteFacts, SiteIndex } from './agent-text'
import { AI_TRAIN, MCP_URL, REPO_URL, SITE_NAME, SITE_URL, abs } from './site'

export const siteFacts: SiteFacts = {
  siteUrl: SITE_URL,
  repoUrl: REPO_URL,
  abs,
  mcpUrl: MCP_URL,
  aiTrain: AI_TRAIN,
}

let memo: Promise<SiteIndex> | null = null

async function buildProject(owner: string, repo: string, base: Awaited<ReturnType<typeof searchProjects>>[number]): Promise<IndexProject> {
  const [updates, decisions, signals, volunteers] = await Promise.all([
    getProjectUpdates(owner, repo).catch(() => []),
    getProjectDecisions(owner, repo).catch(() => []),
    getProjectSignals(owner, repo).catch(() => []),
    getProjectVolunteers(owner, repo),
  ])
  const path = `/projects/${owner}/${repo}`
  return {
    id: `${owner}/${repo}`,
    owner,
    repo,
    name: base.name,
    pitch: base.pitch,
    tags: base.tags,
    stars: base.stars,
    updated_at: base.updatedAt,
    page_url: abs(`${path}/`),
    markdown_url: abs(`${path}/index.md`),
    json_url: abs(`${path}/index.json`),
    repo_url: `https://github.com/${owner}/${repo}`,
    updates: updates.map((u) => ({ id: u.id, title: u.title, summary: u.summary, date: u.date })),
    decisions: decisions.map((d) => ({ title: d.title, domain: d.domain, confidence: d.confidence })),
    volunteers: volunteers.policy,
    tasks: volunteers.tasks,
    signals: signals.map((s) => ({ number: s.number, type: s.type, status: s.status, assignees: s.assignees, title: s.title, votes: s.votes, url: s.url })),
  }
}

export function getSiteIndex(): Promise<SiteIndex> {
  memo ??= (async () => {
    const projects = await searchProjects()
    const built = await Promise.all(projects.map((p) => buildProject(p.owner, p.repo, p)))
    return {
      name: SITE_NAME,
      site_url: SITE_URL,
      generated_at: new Date().toISOString(),
      projects: built,
    }
  })()
  return memo
}

export async function getIndexProject(owner: string, repo: string): Promise<IndexProject | null> {
  const index = await getSiteIndex()
  return index.projects.find((p) => p.owner === owner && p.repo === repo) ?? null
}
