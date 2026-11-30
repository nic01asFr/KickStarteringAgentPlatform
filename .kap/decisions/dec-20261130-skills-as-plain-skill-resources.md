---
id: dec-20261130-skills-as-plain-skill-resources
type: decision
title: Serve skills as plain skill:// resources, not the full Skills extension yet
domain: technical
confidence: 0.8
timestamp: '2026-11-30T00:00:00.000Z'
rationale: >-
  The official MCP Skills extension (io.modelcontextprotocol/skills, SEP-2640,
  Final since 2026-09-13) adds skills/list and skills/get and is specified
  against protocol revision 2026-07-28. The SDK this package depends on
  (@modelcontextprotocol/sdk ^1.0.0) predates that revision. The extension
  itself says a client that does not implement it sees skill:// resources as
  ordinary resources, and it recommends the skill://<name>/SKILL.md layout. So the
  server exposes every skill file as a resource under that URI today, with the
  SKILL.md name and description as resource metadata, and can add the
  extension's methods when the SDK moves. Skill content follows the Agent Skills
  specification (name equal to the directory, description under 1024 characters).
alternatives_rejected:
  - option: Implement skills/list and skills/get by hand on SDK 1.x
    reason: Targets a protocol revision the SDK does not speak; fragile and likely to break on upgrade.
  - option: Do not serve skills over MCP, plugin only
    reason: Leaves clients other than Claude Code without the operating guide, which is the point of the MCP service carrying as much as possible.
  - option: Copy the skills into the MCP package source
    reason: Two copies drift. They live in plugins/bigstarter/ and are copied into dist/ at build.
---
Implementation notes:

- Single source: `plugins/bigstarter/skills/`. `scripts/bundle-plugin-assets.mjs`
  copies it, with `brief-core.mjs`, into `dist/` at build; the HTTP image copies the
  same two things next to the bundle.
- Assets are located from the entry script, not `import.meta.url`, so they also
  resolve in the esbuild CJS bundle of the HTTP image. When absent, skill resources
  are simply not listed and the brief tool says so.
- The HTTP image never built since PR #18 because `prompts.ts` imports the removed
  `local-pkg`. The Dockerfile now stubs `prompts.ts` like it already stubs
  `tools/index.ts`; the BigStarter prompt is registered elsewhere and stays available.
