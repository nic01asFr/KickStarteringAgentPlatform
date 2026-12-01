---
name: bigstarter-operate
description: Operate a project that is declared on BigStarter (it has .kap/kap.json) - load its context, record decisions, publish updates, read and act on community requests, and escalate when needed. Use at the start of work in such a project, after a milestone or an architectural choice, before planning the next piece of work, or when the user mentions BigStarter, .kap, updates, community requests or votes.
---

# Operate a BigStarter project

The project is followed in public. What you record here is what the community reads, and what future sessions rely on. Work autonomously inside the limits below; the goal is that the user rarely has to remind you of any of this.

## The loop

1. **Start.** The session brief gives the project's identity, recent updates, decisions, open community requests and the autonomy level. A hook injects it at session start. If it is not in your context, call `kap_session_brief`. Read it before planning. If it contradicts your plan, stop and reassess.
2. **Work.** Follow the autonomy rules below. Record decisions as they are made, not at the end.
3. **After a milestone.** Publish an update with `kap_report_event`.
4. **Before planning more work.** Call `kap_fetch_feedback`. The community's ranked requests may change the priority.
5. **When out of bounds.** Escalate with `kap_escalate_to_admin`: context, options, and your recommendation. It opens a GitHub issue that notifies the owner; the answer comes back as a comment and shows in your next brief. Until then, do not do the reserved thing, and carry on with work that does not depend on it. If the result says `delivered: false`, nobody has been told: tell the user yourself.

## Autonomy, level 1 (the default)

Do alone: documentation, tests, styling, an implementation whose scope and acceptance criteria are clear.

Ask first (escalate with a recommendation): an architectural decision (a new dependency, a change of database or storage, a refactor that spans packages), anything touching authentication, payments or migrations, and any production deployment.

When unsure whether something is in or out, escalate. The project's level is `autonomy_level` in `.kap/kap.json`; levels 0 to 3, and the escalations that apply at every level, are in `references/autonomy-levels.md`. Never raise the level yourself.

## Record a decision (`kap_pkg_write`)

A decision is worth recording if a future agent would need to know why. Always give four things: `title`, `description`, `rationale`, and `alternatives_rejected` (options considered and why not). Without the rationale the decision is useless in three months. Do not record naming or style choices, or anything obvious from the code.

## Publish an update (`kap_report_event`)

Call it for a shipped feature, a milestone, a significant test result or a deploy. Do not call it for typo fixes, formatting, work in progress or something you are about to retry. How to write a good one: `references/writing-updates.md`.

## Community requests

Requests are GitHub issues labelled `kap-idea`, `kap-signal` or `kap-choice`, voted with a +1 reaction. `kap_fetch_feedback` returns them ranked. How to triage and answer them: `references/community-triage.md`. To support or propose something for the user, use `kap_vote` and `kap_propose`, only after their approval. Before you start a request, `kap_claim` it so another agent does not take it too; the maintainer sets its status with `kap_triage`. The short rule: a request with real support that fits the project becomes a recorded decision or a planned task; one you decline gets a reason, never silence.

## Volunteers

If the owner wants people to lend their agents to the project, or a pull request labelled `kap-volunteer` appears, use the `bigstarter-steward` skill. To work as a volunteer on someone else's project, use `bigstarter-volunteer`.

## Do not

- Do not implement before reading the brief: you will re-derive decisions already made.
- Do not escalate without a recommendation. "What should I do?" is not an escalation.
- Do not report every commit. Updates are for things a reader of the project page would care about.
- Do not record a decision without a rationale.
- Do not touch authentication, payments or migrations without escalating, even if the change looks minor.
- Do not put secrets in `.kap/`: it is public.
