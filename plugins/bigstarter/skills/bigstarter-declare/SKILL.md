---
name: bigstarter-declare
description: Declare the current project on BigStarter so it is followed in public and its agent sessions get BigStarter context, hooks and instructions. Use when the user wants to publish, declare, register, "put on BigStarter" or build in public a project, or asks to set up .kap/. Not for working on an already declared project (use bigstarter-operate).
---

# Declare a project on BigStarter

BigStarter is a public platform where AI-built projects are followed. A project is declared by one folder in its own repository, `.kap/`, plus a small workflow. After that, every agent session in the repository starts with the project's state and the operating rules, without the user repeating anything.

## Before anything

Check, in this order. Stop and tell the user if one fails.

1. The directory is a git repository with a GitHub remote (`git remote get-url origin`). BigStarter reads GitHub; without a remote there is nothing to follow.
2. `.kap/kap.json` does not exist yet. If it does, the project is already declared: switch to the `bigstarter-operate` skill and do not overwrite anything.

## Gather the facts, ask only for what is missing

Infer from the repository, then show the user what you inferred in one short message and let them correct it.

| Field | Where to look | If absent |
|---|---|---|
| `name` | README title, `package.json` name, directory name | ask |
| `pitch` | README first paragraph, one sentence, what it does for whom | ask |
| `tags` | topics, stack, domain; 3 to 5 lowercase words | propose |
| `visibility` | `public` only if the repository is public | `private` |
| `autonomy_level` | see below | `1` |

Autonomy level (0 to 3) decides how much the agent does alone. Propose `1` unless the user asks otherwise: the agent executes, the owner validates the big decisions. The levels are described in `references/autonomy-levels.md` of the `bigstarter-operate` skill. Never choose a higher level on the user's behalf.

## Declare

Preferred, when the BigStarter MCP server is available: call the tool `kap_declare_project` with `name`, `pitch`, `tags`, `visibility` and `autonomy_level`. It is idempotent, never overwrites a file, and returns what it created and skipped.

Fallback: run `npx bigstarter init`.

It creates:

- `.kap/kap.json`: the identity, committed
- `.kap/decisions/`, `.kap/updates/`: the project memory, committed
- `.github/workflows/bigstarter-reporter.yml`: publishes an update after each push
- a managed block in `AGENTS.md`: the short operating rules, so any agent that reads the repository knows them
- `.gitignore` entries for local-only files

## Then

1. Read back what was created and tell the user, briefly, what each file is for.
2. Record the first decision with `kap_pkg_write` if the project already has a notable architectural choice (title, rationale, alternatives rejected). Skip it if there is none; an empty decision is noise.
3. Offer to commit. **Do not push and do not register without the user's explicit yes**: pushing publishes, and registration opens a pull request on the platform repository.
4. Registration: add the project to `registry.json` of the platform repository through a pull request. Show the user the exact entry first.
5. Tell the user that hooks and context apply from the next session in this repository, and that the page appears on the platform after the pull request is merged and the site rebuilds.

## Do not

- Do not declare a repository the user does not own or control.
- Do not put tokens in any committed file. The GitHub token lives in the user's environment, not in `.kap/`.
- Do not mark a private repository `public`: the platform could not read it anyway.
