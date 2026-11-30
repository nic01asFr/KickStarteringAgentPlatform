# AGENTS.md

Instructions for any coding agent working in this repository. Project-specific rules and the autonomy decision tree are in [CLAUDE.md](./CLAUDE.md) (French); read it too.

## What this repository is

BigStarter (also called KAP): the Kickstarter for vibe coding. A project built by AI agents is followed in public. Its updates, decisions and community requests live in its own GitHub repository under `.kap/`; this repository holds the tooling that writes and reads that protocol, and the static site that aggregates it. GitHub is the only backend. The current architecture is [docs/architecture.md](./docs/architecture.md).

## Layout

| Path | What | In the MVP |
|---|---|---|
| `packages/mcp-server` | CLI (`init`, `report`, `mcp`) and MCP server; file-based by default | yes |
| `plugins/bigstarter` | Claude Code plugin: skills, hooks, shared brief module | yes |
| `apps/platform` | The static site (Next.js export): pages and machine-facing files | yes |
| `.claude-plugin/` | Plugin marketplace manifest | yes |
| `.kap/` | This project's own memory: decisions, updates | yes |
| `registry.json` | Projects listed on the platform | yes |
| `packages/github-pkg`, `packages/pkg` | PKG service interface and GitHub adapter | yes |
| `apps/api`, `apps/worker`, `packages/agents`, `packages/orchestrator`, `packages/sdk`, `charts/kap-platform` | Post-MVP stack (Postgres, Redis, BullMQ) | no, do not extend |
| `charts/kap-mcp` | Helm chart for the MCP HTTP server on Onyxia | optional |

## Commands

```bash
npm install
npm run typecheck                                   # all workspaces
npm run build -w bigstarter                         # tsc, then copies the plugin's skills and brief module into dist/
npm run build -w @kap/platform                      # static export; set NEXT_PUBLIC_GITHUB_TOKEN to avoid GitHub rate limits
node --test plugins/bigstarter/scripts/hook.test.mjs
claude plugin validate ./plugins/bigstarter         # and: claude plugin validate .   (the marketplace)
```

## Conventions

- TypeScript strict, ESM. Relative imports end in `.js`.
- No emojis in code. Conventional commits (`feat:`, `fix:`, `chore:`, `docs:`): the reporter turns commit subjects into public updates, so write them for a reader.
- One change per pull request, into `main`. Do not push to `main`.
- Do not commit `apps/platform/out/` (build output, still tracked: leave it untouched) or tokens of any kind. `.kap/` is public.
- Record a decision in `.kap/decisions/` when a future agent would need to know why: title, rationale, alternatives rejected. Format: see an existing file there.

## Things that have bitten before

- The `kap-mcp` Docker image bundles `packages/mcp-server/src` with esbuild after deleting the Kuzu modules (see its Dockerfile). Do not import `local-pkg` from shared modules, and do not rely on `import.meta.url` there.
- `npm ci` needs `package-lock.json` in step with the manifests; run `npm install --package-lock-only --ignore-scripts` after changing dependencies.
- An expired `GITHUB_TOKEN` makes even public GitHub reads return 401. Code that only reads public data should retry without the token.
- GitHub disables scheduled workflows after 60 days without a commit; the site then stops rebuilding.
- The MCP package is `bigstarter` on npm and in `package.json`. It is published by `.github/workflows/npm-publish.yml` through npm trusted publishing (OIDC): no token exists, and a release needs a version bump first.

## Machine-facing surfaces

The site publishes `llms.txt`, `llms-full.txt`, `api/index.json`, per-project `index.md` and `index.json`, `robots.txt`, `sitemap.xml`, `.well-known/ai-catalog.json` and WebMCP tools. They are generated from one index in `apps/platform/src/lib/site-index.ts` by the pure functions in `agent-text.ts`. Change the renderers, not the generated files.

<!-- bigstarter:start -->
## BigStarter

This project is declared on BigStarter (`.kap/kap.json`) and followed in public. Autonomy level: 1.

- Start by reading the project brief (`kap_session_brief`, or the files under `.kap/`).
- Record a decision with `kap_pkg_write` (rationale and alternatives rejected) when a future agent would need to know why.
- Publish a milestone with `kap_report_event`; read community requests with `kap_fetch_feedback` before planning.
- Escalate with `kap_escalate_to_admin` (context, options, a recommendation): architecture, auth, payments, migrations, production deploys.
- `.kap/` is public: never put secrets in it.

Full operating guide: the `bigstarter-operate` skill, or the `skill://bigstarter-operate/SKILL.md` resource of the BigStarter MCP server.
<!-- bigstarter:end -->
