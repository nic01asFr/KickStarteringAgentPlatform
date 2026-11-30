---
id: dec-20261130-agents-operate-through-one-shared-core
type: decision
title: One shared core feeds the plugin hooks and the MCP server
domain: architecture
confidence: 0.85
timestamp: '2026-11-30T00:00:00.000Z'
rationale: >-
  The goal is agents that operate a BigStarter project almost on their own: they
  start with the project's state and the rules, are reminded at the right
  moments, and are stopped where the owner reserved the decision. That has to
  work in Claude Code (hooks) and in any other MCP client. A single dependency-free
  module (plugins/bigstarter/scripts/brief-core.mjs) builds the brief and takes
  the guard decisions. The plugin hooks run it straight from the installed
  plugin, so they work offline and right after install; the MCP server bundles
  the same file, so kap_session_brief, the kap://brief resource and the
  bigstarter_operate prompt return exactly what the hook injects. The skills
  have the same single source and are served by the MCP server as skill://
  resources.
alternatives_rejected:
  - option: Hooks that call `npx bigstarter hook ...`
    reason: Depends on the npm release and on network at every session start; a hook that fails there is noise, and the package name is not settled.
  - option: Duplicate the brief logic in TypeScript for the MCP server
    reason: Two implementations of the same rules drift; the agent would get a different brief depending on the client.
  - option: Hooks only, no MCP equivalent
    reason: Leaves every non-Claude-Code client without the operating loop.
  - option: A Stop hook that blocks until updates are published
    reason: Risks loops and nags on trivial work; the post-commit reminder and the skill carry the same intent without blocking.
---
What each part does:

- Hooks (Claude Code plugin): SessionStart injects the brief; PreToolUse asks before
  changes the autonomy level reserves for the owner; PostToolUse reminds, after a
  git commit or push, to publish a milestone or record a decision. All fail open and
  stay silent in a repository that is not declared.
- MCP server: `kap_declare_project` (stdio only, it writes to disk),
  `kap_session_brief`, `kap://brief`, `skill://` resources, the
  `bigstarter_operate` prompt, and server `instructions`.
- Guard rails follow `autonomy_level` as defined in CONCEPT.md: level 0 asks before
  any change outside `.kap/`; levels 0 and 1 ask before authentication, payments
  and migrations. Levels 2 and 3 are not enforced by hooks.

Known cost: the feedback ranking exists twice, in `github-feedback.ts` (TypeScript)
and in `brief-core.mjs`, because the hook cannot import the compiled package.
Worth unifying once the package is released and hooks can rely on it.
