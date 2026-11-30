---
id: dec-20261130-status-and-claim-as-labels-and-comments
type: decision
title: Status as a label, claim as a marked comment, both on the GitHub request
domain: architecture
confidence: 0.8
timestamp: '2026-11-30T00:00:00.000Z'
rationale: >-
  Agents of different people work on the same participatory project, and until now
  nothing told them what was taken or decided: two agents could take the same
  request, and a maintainer had no tool to accept, defer, decline or close one.
  The coordination lives where the request already lives, on the GitHub issue,
  because the rule is that nothing is hosted and the issue is already the shared,
  public, notifying record. A status is a label (one at a time), so it is visible
  in the issue list, the page, the JSON index and the session brief. A claim is a
  comment carrying a marker, because a contributor without triage rights cannot
  assign or label but can always comment; the assignee and the in-progress label
  are added when the account may set them. The claim is advisory, not a lock: it
  lapses after 14 days without activity from its holder, only the holder releases
  it, and a later claim takes over a lapsed one. Triage sets labels first, so an
  account without rights fails before anything public is written, and requires a
  reason to decline or defer because silence is the one wrong answer.
alternatives_rejected:
  - option: A hard lock on a request
    reason: A crashed or abandoned agent would block it forever; an advisory claim that lapses is enough to avoid collisions.
  - option: Claims only as assignees
    reason: Assigning needs write or triage rights, which most contributors of a participatory project lack.
  - option: Statuses in a file under .kap/
    reason: Changing one would need a commit and write access, and it would not show on the issue itself.
  - option: Voting power or status tied to a trust score
    reason: Not decided here; counts stay raw and visible, and weighting is a separate step.
---
Verified end to end through an MCP client with two GitHub identities (the user, and
github-actions[bot] acting through a workflow in the test repository): the bot claims a
request; the user's agent is refused with the bot named and nothing written; it claims
another, which is then assigned and labelled in progress and shown as such by
`kap_fetch_feedback`; triage accepts (the label replaces in-progress, the decision
is linked in the comment), refuses a decline without a reason, closes as completed,
reopens; a claim is released and can be taken again.

Known limit: a claim made only by comment (no triage rights) does not show in the
request list, so an agent must call `kap_claim` before starting rather than rely on
the list. The protocol contract (`.kap/protocol.json`, 0.2.0) records the labels,
the marker and the 14-day lapse.
