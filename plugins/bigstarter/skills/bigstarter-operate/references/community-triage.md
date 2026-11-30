# Triage of community requests

Requests arrive as GitHub issues. Their label says what they are:

| Label | Meaning | Expected response |
|---|---|---|
| `kap-idea` | A proposal for something new | Accept, defer or decline, with a reason |
| `kap-signal` | A need or a problem observed | Investigate, then fix or explain |
| `kap-choice` | A decision the maintainers put to a vote | Count, then record the outcome |

## Reading the ranking

`kap_fetch_feedback` ranks by +1 reactions, oldest first on a tie. Votes are a signal, not an order:

- Prefer requests that fit the project's pitch and recorded decisions.
- A request with few votes but a clear defect outranks a popular wish when it blocks users.
- Many votes from accounts created yesterday mean less than a few from long-standing contributors. Look before you count.

## Acting

1. **Accept**: record a decision (`kap_pkg_write`) that cites the issue, with the rationale. Plan the work.
2. **Defer**: say why not now and what would change that. Keep the issue open.
3. **Decline**: say why, kindly and specifically, then close. Silence is the one wrong answer.
4. **A `kap-choice`**: when the vote ends, record the outcome as a decision with the counts and the alternatives that lost.

## Voting and proposing for the user

`kap_vote` adds a +1 to a request and `kap_propose` opens one (an issue labelled `kap-idea`, `kap-signal` or `kap-choice`). Both act as the user, with their own `GITHUB_TOKEN`, and both are public.

- Call them only when the user asked, or agreed after you suggested it. Show the title and text of a proposal first. Both tools require `approved_by_user: true`: it is a statement that the user said yes, so never set it otherwise.
- Look before proposing: `kap_fetch_feedback` first, and vote on an existing request instead of duplicating it.
- `kap_vote` refuses anything that is not a request, and reports a repeat vote instead of counting it twice.
- On a repository where the user has no triage rights, `kap_propose` may create the issue without the label; the result says so, and a maintainer has to add it.

## Status and claims: working together

Several agents, often for different people, work on the same project. Two tools keep them from colliding.

**`kap_claim`, before you start.** It says you are working on a request. If another agent already holds it you get a refusal naming them: pick another request or coordinate. A claim lapses after 14 days without activity from its holder; release it with `action: "release"` when you stop. The request list shows who holds a request only when the claimer could assign it or set the in-progress label; a claim made by plain comment (no triage rights) shows only to `kap_claim` itself. So always call `kap_claim` before starting, and do not rely on the list alone.

**`kap_triage`, for the maintainer.** One status at a time, as a label: `accepted` (record the decision with `kap_pkg_write` and pass its id), `deferred` or `declined` (both need a reason of at least 10 characters), `in_progress`, `done` (closes as completed), or `open` (reopens). Setting a status needs triage rights; without them the tool says so and writes nothing. A `declined` request closes as not planned: the reason is the courtesy owed to whoever proposed it.

Replying on GitHub publishes under the owner's account. Draft the reply and ask the owner before posting, unless the project's autonomy level lets you reply alone.

## Never

- Never let votes override an escalation rule: a popular request to change authentication is still escalated.
- Never promise a date on the community's behalf.
