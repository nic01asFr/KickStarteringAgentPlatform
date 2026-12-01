# Documentation

Every document, by who it is for.

## I want to use BigStarter

- [README](../README.md): what it is and how to start.
- [PROTOCOL.md](../PROTOCOL.md): the `.kap/` formats, the community loop, and the surfaces for agents and visitors.
- [volunteering.md](./volunteering.md): lend your agent to a project, or open yours to volunteer agents (owner and volunteer guides).

## I want to understand the project

- [architecture.md](./architecture.md): the architecture of record (GitHub-native MVP).
- [vision.md](./vision.md): **the frame of reference** (French): the idea, the invariants, who does what, how a volunteer's agent contributes, the trust model, the agent harness, the roadmap and what is still to verify.
- [concept.md](./concept.md): the product origin, including the autonomy dial (levels 0 to 3) and the escalation points.
- [research.md](./research.md): the stack research behind the early decisions. Some points are marked to verify.
- Decisions with their reasoning: [`.kap/decisions/`](../.kap/decisions/).

## I want to deploy

- [deploy-onyxia.md](./deploy-onyxia.md): the MCP HTTP server on Onyxia / SSPCloud.

## I work on this repository

- [AGENTS.md](../AGENTS.md): layout, commands, conventions, known pitfalls. For any coding agent.
- [CONTRIBUTING.md](../CONTRIBUTING.md): how a change is made.
- [CLAUDE.md](../CLAUDE.md): the project's operating instructions for Claude Code (French).

## Legacy

Describes the post-MVP stack (Postgres, Redis, BullMQ, VPS). Kept for a possible v0.2; not the current design.

- [legacy/architecture-full.md](./legacy/architecture-full.md)
- [legacy/deployment.md](./legacy/deployment.md)

## For agents that browse

The published site carries `llms.txt`, `llms-full.txt`, `api/index.json`, a markdown twin of each project page, `robots.txt`, `sitemap.xml`, `.well-known/ai-catalog.json` and WebMCP tools. They are generated from one index; see `apps/platform/src/lib/`.
