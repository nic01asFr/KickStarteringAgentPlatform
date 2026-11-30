---
id: dec-20261130-votes-without-hosting
type: decision
title: Votes without anything to host: GitHub link, live counts, and the user's own agent
domain: architecture
confidence: 0.9
timestamp: '2026-11-30T00:00:00.000Z'
rationale: >-
  The rule is that BigStarter has nothing to host. The first plan for one-click
  voting was GitHub's OAuth Device Flow from the static page. It cannot work:
  github.com/login/device/code and github.com/login/oauth/access_token send no
  CORS headers (checked with curl, and in a real browser from the site's origin,
  where both fail with "Failed to fetch"), so a browser blocks them whatever
  client_id is used. api.github.com does allow browsers, but only once there is a
  token to send. Getting a user's token in a page needs either a relay that
  passes tokens through a server we run (against the rule, and a trust problem),
  or a client secret (a backend). So a vote stays what the protocol says it is, a
  +1 reaction on the GitHub issue. The page links to the issue and shows the
  counts live from api.github.com (open to browsers, no token needed to read).
  For one-step voting, the client is the user's own agent: the MCP server
  votes and proposes with the user's own token, after asking them.
alternatives_rejected:
  - option: Device Flow from the page
    reason: Blocked by the browser (no CORS on github.com OAuth endpoints); the earlier plan never worked.
  - option: A CORS relay (for example a Cloudflare Worker) for the two OAuth calls
    reason: Something to host and keep, and visitors' tokens would pass through it.
  - option: Ask visitors to paste a personal access token into the page
    reason: Teaches the wrong habit and puts a credential in the browser.
  - option: A GitHub App with the web flow
    reason: Needs a client secret, therefore a backend.
---
What changed on the page:

- It now shows every request type the protocol defines (`kap-idea`, `kap-signal`,
  `kap-choice`); before, only `kap-signal` appeared, so ideas never showed up.
- Counts refresh in the browser from api.github.com (one call, cached for five
  minutes per tab). The anonymous limit is 60 an hour per visitor; on any failure the
  counts from the last build stay on screen.
- The ranking function is shared by the build and the page (`lib/feedback.ts`), and is
  the same rule as `kap_fetch_feedback`: votes, then oldest first.

Verified in a browser with the GitHub API stood in for: ranking, pull requests and
closed issues ignored, a title containing HTML shown as text, one API call, and the
403 case leaving the build's numbers in place with no console error.
