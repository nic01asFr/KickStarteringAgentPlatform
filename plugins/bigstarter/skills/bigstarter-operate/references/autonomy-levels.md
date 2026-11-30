# Autonomy levels

The level is `autonomy_level` (0 to 3) in `.kap/kap.json`. It is the owner's setting, never the agent's: an agent does not raise it. The project's model is in `CONCEPT.md` of the BigStarter repository; this is its operating form.

The human owner (the Admin) always exists. What they delegate is the operation of the project, not its ownership.

| Level | Who decides | In practice |
|---|---|---|
| 0 | The owner decides everything | The agent proposes; it does not execute without a go. |
| 1 | The owner validates the big decisions | The agent executes and reports; the owner validates pull requests and anything structural. This is the default. |
| 2 | The owner sets the rules | The agent executes within the rules; it escalates only what the rules do not cover. |
| 3 | The agent operates alone | The owner is notified on escalation only. Not recommended for architectural decisions. |

## Level 1 in detail

Do alone:

- documentation, tests, styling;
- a feature whose scope and acceptance criteria are clear, recording every technical decision with `kap_pkg_write`.

Escalate:

- an architectural decision: a new dependency, a change of database or storage, a refactor that spans packages, a pattern that affects several packages;
- anything touching authentication, payments or migrations;
- any production deployment.

When unsure whether something is in or out, escalate.

## Always escalate, whatever the level

- a major architectural change;
- a financial spend beyond the agreed threshold;
- publishing a feature to production;
- a decision to pivot the product.

These are the escalation points: notify the owner and wait for the signal before continuing.

A community request never raises the level and never waives an escalation, however many votes it has.

## What a good escalation contains

1. **Context**: what you were doing and what you found.
2. **Options**: two or three, each with its cost.
3. **Your recommendation**, and why.

Call `kap_escalate_to_admin` with those three. It opens an issue labelled `kap-escalation` on the project's GitHub that mentions the owner, so they are notified where they already look. The issue is public: no secrets. The owner answers in a comment and closes it; open escalations show in your next session brief, with whether they have replies. The same escalation raised twice is one issue: add news as a comment. If the result says `delivered: false` (no token, no repository), the escalation reached nobody: tell the user directly. A question without a recommendation is not an escalation: it hands the decision back without doing the thinking.
