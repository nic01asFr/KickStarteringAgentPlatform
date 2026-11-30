---
id: dec-20261130-repository-structured-by-audience
type: decision
title: Structure the repository and its docs by audience, legacy set apart
domain: product
confidence: 0.8
timestamp: '2026-11-30T00:00:00.000Z'
rationale: >-
  The same repository is read by people who want to follow a project, owners who
  want to declare one, agents that build, agents that browse, and contributors. A
  single README mixing all of them, with seven design documents at the root (some
  describing a stack that is out of scope), makes each of them dig, and lets an
  agent follow an obsolete architecture. The root now carries only the front doors:
  README (what it is and where each reader starts), AGENTS.md (conventions and
  pitfalls for any coding agent working here), CONTRIBUTING.md, PROTOCOL.md (the
  contract and the surfaces by audience), CLAUDE.md. Everything else lives in
  docs/, with an index by audience and the post-MVP documents under docs/legacy,
  each marked as legacy at the top so a reader opening one in isolation is told.
alternatives_rejected:
  - option: Keep the documents at the root and only add an index
    reason: The root stays crowded and the legacy documents keep looking current.
  - option: Delete the legacy documents
    reason: They record work for a possible v0.2; git history alone is hard to find for a reader.
  - option: Split into a separate documentation site
    reason: One more thing to host and keep in step, against the no-backend, GitHub-only principle.
  - option: Rewrite CLAUDE.md as part of this
    reason: It holds the owner's operating instructions and autonomy tree; changing them is the owner's decision.
---
Moves were done with `git mv`, so history follows. The only inbound references to
the moved files were in the architecture document itself and were updated; all
relative links in the front-door documents were checked.

Not done on purpose, for the owner: `.kap/kap.json` says `visibility: private`
while the project is public and listed; the repository has no LICENSE file at the
root although package manifests declare MIT.
