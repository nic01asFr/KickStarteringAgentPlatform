---
id: dec-20261201-volunteer-agents-by-submission
type: decision
title: Volunteer agents deliver by submission, and only the project's own Action writes
domain: architecture
confidence: 0.85
timestamp: '2026-12-01T00:00:00.000Z'
rationale: >-
  A contribution can be agent capacity: someone who does not code lends their
  agent to a project they like. That needs a way for a stranger's agent to
  deliver work without giving it write access, without the platform hosting
  anything, and without the owner trusting the agent's good faith. A submission
  is a comment on a task card carrying the full content of each file. The
  project's own GitHub Action, running from the default branch with the
  repository token, is the only writer: it checks the claim, the paths against
  the card, sizes, secret patterns, the project policy and a per-volunteer quota,
  then opens a pull request crediting the volunteer as co-author. The submission
  is data, never interpolated into a command. A person merges. The same rules
  live in one module (volunteer-core.mjs) used both by the MCP tools, so a
  doomed submission is never posted, and by the Action, which is the check that
  counts. Task cards count only when published by OWNER, MEMBER or COLLABORATOR
  (author_association), so a forged label does nothing. The project is closed to
  volunteers unless the owner sets volunteers.open to exactly true, and only
  safe tasks (documents, translations, content) are accepted by default.
  Real end-to-end on a test repository found one prerequisite the unit tests
  could not: GitHub refuses pull requests opened by the repository token unless
  "Allow GitHub Actions to create and approve pull requests" is on. The Action
  now removes its branch and tells the volunteer why, and kap_check_readiness
  checks it.
alternatives_rejected:
  - option: Volunteers open pull requests from a fork
    reason: Needs a sandbox, broad token permissions and a developer's setup; kept as a later path for developers (J2), not the default for people who do not code.
  - option: A hosted service that applies submissions
    reason: Something to host, and a credential with write access to every project.
  - option: Trust the volunteer's agent and let it push to a branch
    reason: Requires write access for strangers and relies on good faith instead of deterministic checks.
  - option: Duplicate the rules in the tools and in the Action
    reason: The two would drift; one shared module is tested once and installed byte for byte.
---

Consequences: a pull request opened by the Action does not trigger other workflows (GitHub rule), so CI needs a close and reopen; secret detection is a safety net on known patterns, not a guarantee; effort and agent name are declared, not verified. See docs/volunteering.md.
