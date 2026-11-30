---
id: dec-20261130-agent-votes-need-stated-approval
type: decision
title: An agent votes and proposes only on the user's stated approval, and only on real requests
domain: product
confidence: 0.85
timestamp: '2026-11-30T00:00:00.000Z'
rationale: >-
  With nothing hosted, one-step voting goes through the user's own agent and
  token (see dec-20261130-votes-without-hosting). A vote or a proposal is public
  and carries the user's name, so an agent must never do it on its own
  initiative, and a vote must not be usable to react on arbitrary issues. The
  tools therefore require approved_by_user set to true (a schema-level literal:
  a call without it is rejected before any request is made, which forces the
  agent to state that the user agreed rather than assume it); kap_vote checks
  that the issue is open, is not a pull request, and carries a KAP label before
  reacting; a repeat vote is reported, not counted twice; and the owner/repo
  value, which ends up in a URL that carries the token, is validated (an owner is
  alphanumeric with hyphens, and . or .. is refused: a unit test found that
  "../x" was accepted and would have normalised to a different API path).
alternatives_rejected:
  - option: Let the agent vote whenever it judges a request worthwhile
    reason: A public act under the user's name; the owner, not the agent, decides to speak for them.
  - option: Rely on the tool description alone ("ask the user first")
    reason: Advice an agent can skip; a required field makes skipping a visible, deliberate act.
  - option: Allow reactions on any issue
    reason: Turns a community tool into a general GitHub client acting as the user.
  - option: Create the label when it is missing
    reason: Needs triage rights the user may not have on someone else's repository; the result says so instead.
---
Verified end to end through an MCP client with a real token on a test repository:
no token gives a clear refusal; a missing or false approval is rejected by the schema;
`../x` is refused; propose creates a labelled issue; vote counts once and a repeat
is reported; an unlabelled issue is refused; and `kap_fetch_feedback` then returns the
proposal with its vote, which closes the loop from the community to the agent.

GitHub's label-filtered issue listing is eventually consistent: a request created a
moment ago may take a few seconds to appear in `kap_fetch_feedback`.
