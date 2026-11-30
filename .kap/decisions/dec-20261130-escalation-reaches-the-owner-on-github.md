---
id: dec-20261130-escalation-reaches-the-owner-on-github
type: decision
title: An escalation is a GitHub issue that mentions the owner, and comes back in the brief
domain: architecture
confidence: 0.85
timestamp: '2026-11-30T00:00:00.000Z'
rationale: >-
  Autonomy only means something if an agent that reaches its limit can reach the
  owner. kap_escalate_to_admin wrote a local file and printed to stderr: nobody
  was told, so the whole escalation mechanism of the autonomy levels was silent
  for any project whose owner was not watching that terminal. The owner is
  already notified by GitHub, so the escalation becomes an issue labelled
  kap-escalation that mentions them, with the context, the options and the
  recommendation, which is what the owner needs to decide without opening
  anything else. It costs nothing to host. The owner answers in a comment and
  closes it, and open escalations appear in the agent's next session brief with
  whether they have replies, so the agent learns the outcome and knows not to
  do the reserved thing meanwhile. If nothing could be delivered (no token, no
  repository, a refusal) the tool says NOT delivered and tells the agent to tell
  the user, because a silent escalation is worse than none.
alternatives_rejected:
  - option: Keep the local file and the stderr line
    reason: Nobody reads them; this was the problem.
  - option: A comment on an existing tracking issue
    reason: Needs a known issue and buries a decision among other comments.
  - option: A custom notification channel (email, webhook)
    reason: Something to host or configure; GitHub already notifies the owner.
  - option: Require the user's approval before escalating
    reason: Escalating is the safe act and the agent's duty at its limit; asking first would defeat the point. The issue is public, so the description says: no secrets.
---
Two weaknesses found while testing against a real repository, both fixed:

- GitHub's label-filtered listing lags by a few seconds, so a retry right after the
  first call created a duplicate (two issues two seconds apart). The same escalation
  is now remembered by the process for a day, and the remote check still covers a
  later session.
- The agent must not mistake a failed delivery for a success: `delivered` is
  explicit, and the message differs.

Verified end to end through an MCP client with a real token: delivered with label and
mention and the options in the text; the same call again returns the same issue; the
brief of the next session lists it without an answer, then with one reply once the owner
comments, then not at all once it is closed; and without a token the tool reports not
delivered while the local copy exists.
