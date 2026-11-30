---
id: dec-20261130-machine-surfaces-from-one-index
type: decision
title: Generate every machine-facing surface from one build-time index
domain: architecture
confidence: 0.85
timestamp: '2026-11-30T00:00:00.000Z'
rationale: >-
  LLMs and agents are the first consumers of the platform, so each of them needs
  an entry that fits how it reads: a page to skim (llms.txt), a single read of
  everything (llms-full.txt), structured data (api/index.json, per-project
  index.json), a markdown twin of every page, crawler rules (robots.txt,
  sitemap.xml), browser tools (WebMCP) and domain discovery (AI Catalog). One
  aggregation of the GitHub data feeds all of them, so they cannot drift apart,
  and the renderers are pure functions that are tested without Next or the
  network. No new dependency: Next route handlers already export statically.
alternatives_rejected:
  - option: Hand-written llms.txt and robots.txt committed to public/
    reason: Goes stale as soon as a project or an update is added, and the project list is data.
  - option: Runtime API (server or edge functions) for agents
    reason: Breaks the no-backend principle and the free static hosting.
  - option: Publish a Server Card with no remote endpoint
    reason: The card describes remotes only; with none it is noise. The AI Catalog stays valid with zero entries and gains the card once BIGSTARTER_MCP_URL is set.
  - option: WebMCP tools that write (vote, open issues)
    reason: The spec is a moving draft and writing needs the user's GitHub identity. Tools are read-only and hand over a GitHub link; the user acts.
---
Machine-facing files are produced by `apps/platform/src/lib/agent-text.ts` from the
index built in `site-index.ts`.

Choices worth challenging:

- `robots.txt` forbids training crawlers by default (`ai-train=no`). Project pages
  mirror other people's repositories, so granting training rights is not ours to
  give. `BIGSTARTER_AI_TRAIN=yes` flips it. Retrieval and user agents are allowed.
- On GitHub Pages the site lives under `/KickStarteringAgentPlatform/`, but crawlers
  and well-known discovery read the host root (`/robots.txt`, `/.well-known/`). The
  files are generated and correct, yet only authoritative once the site is served
  from a host root: a custom domain or a `<user>.github.io` repository. Until then
  agents reach them through the links in llms.txt and the page head.
- WebMCP uses `document.modelContext` (current draft) with `navigator.modelContext`
  as fallback, and does nothing when the browser has neither.
