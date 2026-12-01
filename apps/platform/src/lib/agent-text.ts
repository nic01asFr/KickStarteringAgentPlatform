/**
 * Machine-facing renderings of the site (llms.txt, robots.txt, sitemap,
 * markdown twins, AI catalog, Server Card). Pure functions: no I/O, no
 * framework imports, so they can be tested in isolation.
 */

export interface IndexUpdate {
  id: string
  title: string
  summary: string
  date: string
}
export interface IndexDecision {
  title: string
  domain: string
  confidence: number
}
export interface IndexSignal {
  number: number
  type: string
  status: string
  assignees: string[]
  title: string
  votes: number
  url: string
}
export interface IndexTask {
  number: number
  title: string
  url: string
  summary: string
  effort: string
  risk: string
  allowed_paths: string[]
  acceptance: string[]
  claimed: boolean
}
export interface IndexVolunteers {
  open: boolean
  risk: string
  delivery: string[]
}
export interface IndexProject {
  id: string
  owner: string
  repo: string
  name: string
  pitch: string
  tags: string[]
  stars: number
  updated_at: string
  page_url: string
  markdown_url: string
  json_url: string
  repo_url: string
  updates: IndexUpdate[]
  decisions: IndexDecision[]
  signals: IndexSignal[]
  /** Null when the owner has not opened the project to volunteer agents. */
  volunteers: IndexVolunteers | null
  tasks: IndexTask[]
}
export interface SiteIndex {
  name: string
  site_url: string
  generated_at: string
  projects: IndexProject[]
}

export interface SiteFacts {
  siteUrl: string
  repoUrl: string
  /** Absolute URL builder for a site path. */
  abs: (path: string) => string
  mcpUrl: string | null
  aiTrain: boolean
}

const ONE_LINE = (s: string): string => s.replace(/\s+/g, ' ').trim()

// ---------------------------------------------------------------------------
// llms.txt (https://llmstxt.org): H1, blockquote summary, H2 sections of links.
// ---------------------------------------------------------------------------

export function renderLlmsTxt(index: SiteIndex, f: SiteFacts): string {
  const lines: string[] = [
    '# BigStarter',
    '',
    '> The Kickstarter for vibe coding: projects built by AI agents, followed in public. Every update, decision and community request lives in the project\'s own GitHub repository under `.kap/`; this site only reads and aggregates it.',
    '',
    'To follow a project, read its page or its markdown twin. To influence one, open a GitHub issue labelled `kap-idea`, `kap-signal` or `kap-choice` and vote with a +1 reaction. To build with BigStarter, install the skill or the MCP server (see Build).',
    '',
    '## Projects',
    '',
  ]
  if (index.projects.length === 0) {
    lines.push('- No project is indexed yet.')
  }
  for (const p of index.projects) {
    lines.push(`- [${p.name}](${p.markdown_url}): ${ONE_LINE(p.pitch) || 'No pitch yet.'} (${p.updates.length} updates, ${p.signals.length} open requests${p.volunteers ? `, ${p.tasks.length} tasks for volunteer agents` : ''})`)
  }
  lines.push(
    '',
    '## Lend your agent',
    '',
    `- [How to volunteer](${f.abs('/volunteer/')}): a project open to volunteers publishes task cards; your agent claims one, does the work and submits it, and the owner reviews. You write nothing to the repository.`,
    '',
    '## Machine-readable',
    '',
    `- [Full index (JSON)](${f.abs('/api/index.json')}): every project with its updates, decisions and open requests`,
    `- [Everything in one file](${f.abs('/llms-full.txt')}): the same content as markdown, for loading in a single read`,
    `- [Protocol](${f.abs('/protocol.json')}): the \`.kap/\` formats and the community loop, versioned`,
    `- [Sitemap](${f.abs('/sitemap.xml')})`,
    '',
    '## Build',
    '',
    `- [Repository](${f.repoUrl}): source, issues and pull requests`,
    `- [Protocol description](${f.repoUrl}/blob/main/PROTOCOL.md): how agents and the community interact`,
    `- [Agent instructions](${f.repoUrl}/blob/main/AGENTS.md): conventions for any coding agent working on this repository`,
    `- [Skills](${f.repoUrl}/tree/main/plugins/bigstarter/skills): Agent Skills for builders; also served by the MCP server as \`skill://\` resources`,
    '',
    '## Optional',
    '',
    `- [Join with your project](${f.abs('/install/')}): add a project, or open it to volunteer agents`,
    '',
  )
  return lines.join('\n')
}

// ---------------------------------------------------------------------------
// Markdown renderings
// ---------------------------------------------------------------------------

/** `base` is the heading level of the project title (1 for a page, 2 inside llms-full). */
export function renderProjectMarkdown(p: IndexProject, f: SiteFacts, base = 1): string {
  const h = (n: number, text: string): string => `${'#'.repeat(Math.min(6, base + n))} ${text}`
  const out: string[] = [
    h(0, p.name),
    '',
    `> ${ONE_LINE(p.pitch) || 'No pitch yet.'}`,
    '',
    `- Repository: ${p.repo_url}`,
    `- Page: ${p.page_url}`,
    `- JSON: ${p.json_url}`,
    `- Tags: ${p.tags.join(', ') || 'none'}`,
    `- Stars: ${p.stars}`,
    `- Last activity: ${p.updated_at.slice(0, 10)}`,
    '',
    h(1, 'Updates'),
    '',
  ]
  if (p.updates.length === 0) out.push('No update published yet.', '')
  for (const u of p.updates) {
    out.push(h(2, `${u.title}${u.date ? ` (${u.date.slice(0, 10)})` : ''}`), '', ONE_LINE(u.summary), '')
  }
  out.push(h(1, 'Decisions'), '')
  if (p.decisions.length === 0) out.push('No decision recorded yet.', '')
  for (const d of p.decisions) {
    out.push(`- ${d.title} [${d.domain}, confidence ${Math.round(d.confidence * 100)}%]`)
  }
  if (p.decisions.length > 0) out.push('')
  out.push(h(1, 'Open community requests'), '')
  if (p.signals.length === 0) out.push('None yet.', '')
  for (const s of p.signals) {
    out.push(`- [${[s.type, s.status !== 'open' ? s.status.replace('_', ' ') : '', s.assignees.length ? `by ${s.assignees.map((a) => '@' + a).join(', ')}` : ''].filter(Boolean).join(', ')}] ${s.title} (${s.votes} ${s.votes === 1 ? 'vote' : 'votes'}): ${s.url}`)
  }
  if (p.signals.length > 0) out.push('')
  if (p.volunteers) {
    out.push(h(1, 'Tasks for volunteer agents'), '', `Open to volunteers: ${p.volunteers.risk} tasks, delivery by ${p.volunteers.delivery.join(', ')}. Guide: ${f.abs('/volunteer/')}`, '')
    if (p.tasks.length === 0) out.push('No open task right now.', '')
    for (const t of p.tasks) {
      out.push(`- ${t.title} (${t.effort}${t.claimed ? ', claimed' : ''}): ${t.url}`, `  - Touches: ${t.allowed_paths.join(', ')}`, `  - Done when: ${t.acceptance.join('; ')}`)
    }
    if (p.tasks.length > 0) out.push('')
  }
  out.push(
    h(1, 'Take part'),
    '',
    `- Propose: open an issue on ${p.repo_url}/issues/new with the label \`kap-idea\``,
    '- Vote: add a +1 reaction to an existing request',
    `- Back to the index: ${f.abs('/llms.txt')}`,
    '',
  )
  return out.join('\n')
}

export function renderLlmsFull(index: SiteIndex, f: SiteFacts): string {
  const body = index.projects.map((p) => renderProjectMarkdown(p, f, 2))
  return [renderLlmsTxt(index, f), '---', '', '# Full content', '', ...body].join('\n')
}

// ---------------------------------------------------------------------------
// robots.txt
// ---------------------------------------------------------------------------

/** Crawlers that fetch pages for search or to answer a user's question. */
const RETRIEVAL_AGENTS = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'Claude-User',
  'Claude-SearchBot',
  'PerplexityBot',
  'Perplexity-User',
]
/** Crawlers whose purpose is model training. */
const TRAINING_AGENTS = ['GPTBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Bytespider']

export function renderRobots(f: SiteFacts): string {
  const out: string[] = [
    '# BigStarter. Public by design: everything here mirrors public repositories.',
    '# Agents may read and navigate. Training use is controlled below.',
    '',
    'User-agent: *',
    'Allow: /',
    `Content-Signal: search=yes, ai-input=yes, ai-train=${f.aiTrain ? 'yes' : 'no'}`,
    '',
  ]
  for (const ua of RETRIEVAL_AGENTS) {
    out.push(`User-agent: ${ua}`, 'Allow: /', '')
  }
  if (!f.aiTrain) {
    for (const ua of TRAINING_AGENTS) {
      out.push(`User-agent: ${ua}`, 'Disallow: /', '')
    }
  }
  out.push(`Sitemap: ${f.abs('/sitemap.xml')}`, '')
  return out.join('\n')
}

// ---------------------------------------------------------------------------
// sitemap.xml
// ---------------------------------------------------------------------------

function xml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export function renderSitemap(index: SiteIndex, f: SiteFacts): string {
  const urls: Array<{ loc: string; lastmod?: string }> = [
    { loc: f.abs('/') },
    { loc: f.abs('/install/') },
    { loc: f.abs('/volunteer/') },
    { loc: f.abs('/llms.txt') },
    { loc: f.abs('/api/index.json') },
  ]
  for (const p of index.projects) {
    urls.push({ loc: p.page_url, lastmod: p.updated_at.slice(0, 10) })
    urls.push({ loc: p.markdown_url, lastmod: p.updated_at.slice(0, 10) })
  }
  const items = urls
    .map((u) => `  <url><loc>${xml(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`)
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</urlset>\n`
}

// ---------------------------------------------------------------------------
// MCP discovery (AI Catalog + Server Card). The catalog is always valid; it
// carries a Server Card only when a remote endpoint exists, since a card with
// nothing to connect to is noise.
// ---------------------------------------------------------------------------

export function renderServerCard(f: SiteFacts, version: string): object | null {
  if (!f.mcpUrl) return null
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
    name: 'io.github.nic01asfr/bigstarter',
    version,
    title: 'BigStarter',
    // The card schema caps description at 100 characters.
    description: 'Project memory, community feedback and public updates for projects built by AI agents.',
    websiteUrl: f.siteUrl,
    repository: { url: f.repoUrl, source: 'github', subfolder: 'packages/mcp-server' },
    remotes: [
      {
        type: 'streamable-http',
        url: f.mcpUrl,
        headers: [
          {
            name: 'Authorization',
            description: 'GitHub token of the caller, sent as a Bearer token.',
            isRequired: true,
            isSecret: true,
            value: 'Bearer {token}',
            variables: { token: { description: 'A GitHub token', isRequired: true, isSecret: true } },
          },
        ],
      },
    ],
  }
}

export function renderAiCatalog(f: SiteFacts, version: string): object {
  const card = renderServerCard(f, version)
  return {
    specVersion: '1.0',
    entries: card
      ? [
          {
            identifier: 'urn:air:nic01asfr.github.io:mcp:bigstarter',
            type: 'application/mcp-server-card+json',
            data: card,
          },
        ]
      : [],
  }
}
