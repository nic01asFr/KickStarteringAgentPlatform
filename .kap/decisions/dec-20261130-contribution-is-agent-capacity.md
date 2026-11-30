---
id: dec-20261130-contribution-is-agent-capacity
type: decision
title: A contribution is agent capacity, delivered through two paths, orchestrated by the owner's agents
domain: product
confidence: 0.8
timestamp: '2026-11-30T00:00:00.000Z'
rationale: >-
  The most valuable thing a person who does not code can give a project is the
  agent they already own, lent for a while. That reframes contribution from code
  or ideas to capacity, and it fits the rules of the project: nothing hosted
  (the agent runs at the contributor's, paid by them), no key held by the
  platform, and the owner stays sovereign because the owner's agents publish the
  tasks, check the work and merge it. Delivery takes two paths because contributors
  differ. A non-developer's agent works without executing anything and submits its
  work as a marked comment on the task card; only the owner's side writes to the
  repository, after checking the submission against the card. A developer's agent
  forks the repository, which is only its workspace and not a split of the project,
  works and tests there, and opens a pull request. Both reach the same gates: task
  card, claim, scope check, CI, review. The guarantees are deterministic repository
  settings and automatic checks, never the good faith of an agent. The harness is
  MCP first, with skills and a Claude Code plugin as reinforcement, because the
  agents run at the users' and any MCP client must be able to take part.
alternatives_rejected:
  - option: Contribution as code only
    reason: Excludes the people most likely to lend an agent, and leaves most of the value unused.
  - option: Forking as the only path
    reason: Needs broad tokens and an environment that a non-developer does not have, and exposes them to running code from an unknown project.
  - option: No fork at all
    reason: A developer's agent needs a place to clone, run and test; the submission path cannot give it one.
  - option: Platform-run agents
    reason: Something to host and pay for, and a key to hold; against the founding rules.
  - option: Trust the volunteer's agent to stay in scope
    reason: Unverifiable; the scope is checked by an automatic gate on the owner's side.
---
The full frame, with what is decided, adopted, verified or still to verify, is in
docs/vision.md. Two limits are stated there on purpose: a local consent profile is
only as strong as the restriction of the agent (a compromised agent with file access
can rewrite it), and a task that executes nothing is safer but not safe, because
project content can carry hostile instructions.

Verified while framing: a multi-file pull request can be created through the API alone
(blobs, tree, commit, branch, PR) with no clone and no local command, which is what the
owner side needs to integrate a submission. Not verified: the token rights a volunteer
needs to fork, the role deduced from token permissions, and whether a pull request
created by an Action token triggers the project's CI.
