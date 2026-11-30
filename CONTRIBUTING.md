# Contributing

Thanks for helping. This is a project followed in public, so how a change is made matters as much as the change.

## Before you start

- Read [AGENTS.md](./AGENTS.md): layout, commands, conventions, and what has gone wrong before.
- Look at the open requests: issues labelled `kap-idea`, `kap-signal` and `kap-choice`, ranked by `+1` reactions. Prefer something the community asked for.
- For anything architectural (a new dependency, a change of storage, a pattern across packages), open an issue first with your recommendation. Authentication, payments, migrations and releases are decided by the owner.

## Making a change

1. Branch from `main`; one change per pull request.
2. Write commit subjects a reader of the project page would understand (`feat: ...`, `fix: ...`). They become public updates.
3. Verify what you changed and say how in the pull request: the commands you ran and what they showed. Run the checks listed in AGENTS.md that apply.
4. If a future reader would need to know why you chose this approach, add a decision to `.kap/decisions/` (title, rationale, alternatives rejected).
5. Open the pull request against `main`. Do not merge your own.

## Proposing a project

Declare it with the plugin or `npx bigstarter init`, then add it to `registry.json` in a pull request. See the README.

## Proposing an idea

Open an issue on the repository with the label `kap-idea`. Vote on others with a `+1` reaction.

## Security

Never commit tokens, and never put secrets in `.kap/`: it is public. To report a vulnerability, contact the owner privately (a GitHub security advisory, if enabled) rather than opening a public issue.
