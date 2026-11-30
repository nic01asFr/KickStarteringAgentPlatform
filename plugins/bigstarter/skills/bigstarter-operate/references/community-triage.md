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

Replying on GitHub publishes under the owner's account. Draft the reply and ask the owner before posting, unless the project's autonomy level lets you reply alone.

## Never

- Never let votes override an escalation rule: a popular request to change authentication is still escalated.
- Never promise a date on the community's behalf.
