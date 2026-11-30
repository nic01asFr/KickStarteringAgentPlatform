# Writing a public update

An update is read by someone who does not know the codebase and wonders whether the project is alive and where it is going. Write for them.

## Shape

One to three sentences, plain text, no markdown. Say what changed for a user of the project, then what it enables or what comes next.

## Rules

- **Concrete.** "Votes on GitHub issues now reach the agent before it plans" beats "improved the feedback system".
- **Honest.** Say what does not work yet. A limit stated is trust earned; a limit hidden is found out.
- **No hype.** No "revolutionary", no exclamation marks, no promises of dates.
- **Specific names.** The feature, the issue number, the tool. Not "various improvements".
- **One milestone per update.** Two unrelated things are two updates.

## Examples

Good: "kap_fetch_feedback now reads open GitHub issues labelled kap-idea, kap-signal and kap-choice and ranks them by +1 votes, so community requests reach the agent before it plans. Pull requests and closed issues are ignored."

Weak: "Big improvements to the community loop!"

## Metadata

`event_type` is one of `commit`, `test_run`, `deploy`, `milestone`, `custom`. Use `milestone` for a shipped feature, `deploy` for a release that users can reach, `test_run` when the result itself is the news.
