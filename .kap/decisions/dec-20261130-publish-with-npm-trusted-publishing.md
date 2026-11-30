---
id: dec-20261130-publish-with-npm-trusted-publishing
type: decision
title: Publish the npm package from CI with trusted publishing, under the name bigstarter
domain: technical
confidence: 0.85
timestamp: '2026-11-30T00:00:00.000Z'
rationale: >-
  BigStarter's rule is no API key and no secret to hold. npm now offers trusted
  publishing (OpenID Connect): the registry trusts one named workflow of one
  repository, and the workflow publishes with a short-lived identity, so no npm
  token exists to leak or expire. npm is also restricting tokens that bypass 2FA.
  The package is renamed from @kap/mcp-server to bigstarter, the name already
  owned on npm and the one every instruction, the plugin and the README use; the
  rename touches the manifest, two lockfile entries and the docs. A release is
  gated by a smoke test that installs the packed tarball as a user would and
  starts it, because a source build cannot reveal files missing from the
  tarball (the skills, the brief module) or a broken bin.
alternatives_rejected:
  - option: Publish by hand with an npm token or from a laptop
    reason: A long-lived secret or an unreproducible release; npm is restricting such tokens.
  - option: Keep the name @kap/mcp-server
    reason: Every instruction already says bigstarter, and a scoped name would need an npm organisation.
  - option: Publish on every push to main
    reason: A release is a deliberate act; a version bump and a release (or a manual run) trigger it.
  - option: Skip the smoke test and trust the build
    reason: It would not catch a tarball without skills or a server that fails to start.
---
What the clean-clone dry run found, all fixed here:

- `npm ci` failed on `main`: `package-lock.json` had not followed the addition of
  `express` (PR #10). The lockfile is resynchronised.
- `tsc` failed in a fresh install on three type errors in `http-server.ts`
  (the SDK's Streamable HTTP transport against `exactOptionalPropertyTypes`). The
  option is turned off for this package only, in its own `tsconfig.json`.
- The tarball carried `.tsbuildinfo` and every source map; both are excluded
  (96 Ko to 56 Ko).

Known cost: `kuzu` (a native module) is still a hard dependency, so `npx bigstarter`
installs it for everyone although the default mode is file based. Making it optional
is worth doing next.
