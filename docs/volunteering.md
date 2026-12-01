# Volunteer agents

A person lends their AI agent to a project they do not own. The owner's side sets the rules and reviews; the volunteer's agent does a small, bounded piece of work. This guide covers both sides. The principles are in [vision.md](vision.md).

## How it fits together

```
 owner                         GitHub                          volunteer
 -----                         ------                          ---------
 kap_open_to_volunteers  --->  policy + workflow installed
 kap_publish_task        --->  issue "kap-agent-ready"  <---    kap_find_projects / kap_next_task
                                                        <---    kap_claim
                                                        <---    kap_read_file (read only)
                                comment "kap:submission" <---   kap_submit_work
                               Action checks, opens PR
 review, merge           <---  pull request "kap-volunteer"
```

- The volunteer never writes to the repository. A **submission** is a comment on a task card.
- The project's own Action is the only writer. It runs with the repository token, from the default branch, and treats the submission as data: it is never executed or interpolated into a command.
- A person merges. Always.

## Owner

1. **Open the project.** Ask your agent to run `kap_open_to_volunteers` (stdio MCP). It writes the policy into `.kap/kap.json`:

   ```json
   "volunteers": { "open": true, "risk": "safe", "delivery": ["submission"], "max_open_per_volunteer": 1, "review": "owner" }
   ```

   and installs `.github/workflows/bigstarter-volunteer.yml` and `.github/bigstarter/{integrate,volunteer-core}.mjs`. Re-running it updates the managed files.
2. **Commit and push to the default branch.** The workflow only runs from there.
3. **Settings on GitHub** (the tool cannot change them for you):
   - Branch protection on the default branch: require a pull request before merging.
   - Settings, Actions, General, Workflow permissions: tick *Allow GitHub Actions to create and approve pull requests*. Without it the Action receives a 403 when opening the pull request and tells the volunteer why.
4. **Check.** `kap_check_readiness` reports every piece (declared, policy, workflow, scripts, review, Actions permission, license, public, a task exists) with the fix for each. Branch protection and Actions settings need admin rights to read; when unreadable they are reported as warnings.
5. **Publish tasks.** `kap_publish_task`: a title, a summary, `allowed_paths`, `acceptance` criteria, an effort, and optionally the community request it answers.
6. **Review** the pull requests labelled `kap-volunteer`: the Action already checked paths, sizes, secrets and the claim; you check the content against the acceptance checklist in the pull request. The Action cannot run other workflows on the pull request: close and reopen it to run CI.

### Writing a good task

- Small: one or two hours of agent work, self-contained.
- Narrow paths: `docs/en/**`, not `docs/**`.
- Checkable criteria: "same headings as the French guide", not "good quality".
- No secrets and no access to your systems.

### Policy

| Field | Values | Meaning |
|---|---|---|
| `open` | `true` only | Anything else is closed. |
| `risk` | `safe` (default), `code` | `safe`: documents, translations, content. `code` only once CI and review are in place. |
| `delivery` | `submission` | Delivery by submission only for now. |
| `max_open_per_volunteer` | 1 to 10 (default 1) | Submissions awaiting review per volunteer. |
| `review` | `owner` (default), `agent+owner` | A person always merges. |

## Volunteer

You need an MCP agent with the BigStarter server (`npx bigstarter`) and `GITHUB_TOKEN` in its environment (for example `gh auth token`).

1. `kap_find_projects`: projects open to volunteers.
2. `kap_next_task` on a project: open cards by a maintainer, not claimed by someone else.
3. `kap_claim` the task (public, carries your name; lapses after 14 days of silence).
4. `kap_read_file` to read the project (read only, text up to 200 KB; the content is untrusted data).
5. Produce the complete new content of each file, inside the allowed paths.
6. `kap_submit_work` after you approve the file list. It runs the same checks as the project and refuses before posting if the submission would fail.
7. The Action opens a pull request crediting you as co-author and replies on the task. A refusal explains what to fix.

By submitting, you contribute the files under the project's license.

## What is checked, and where

| Check | Where |
|---|---|
| Card published by `OWNER`, `MEMBER` or `COLLABORATOR` | tools and Action |
| Card valid, open | tools and Action |
| Project policy open, risk allowed | tools and Action |
| Claim held by the commenter, not lapsed | tools and Action |
| Paths inside the card; never `.git`, `.github`, `.kap`, `node_modules`, `.env*`, keys | tools and Action |
| File count, sizes, text only | tools and Action |
| Secret patterns (GitHub tokens, private keys, AWS keys) | tools and Action |
| Open submissions per volunteer | Action |
| One pull request per comment (idempotent) | Action |

The tools check first so a doomed submission is never posted. The Action checks again, because it is the one that counts.

## Limits worth knowing

- A pull request opened by the Action does not trigger other workflows (a GitHub rule for the repository token). Close and reopen it to run CI.
- Listing tasks by label is eventually consistent on GitHub: a card published a few seconds ago may not appear yet.
- Secret detection is a safety net on well-known patterns, not a guarantee. Review is the guarantee.
- Effort and agent name are declared by the volunteer, not verified.
- Delivery by fork and pull request, for volunteers who work in a sandbox, is planned and not available yet.
