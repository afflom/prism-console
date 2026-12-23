# Isolated public shell

The media slot served all seven public shell paths with no-cache. The
installed service worker refuses that header on install. Its registration
also requires HTTPS. In the optional shell package only, the publisher
allows public caching of a GET on one of the seven paths after matching
status, type and every byte to the pinned image. The response must be
non-redirected and have no cookie or Vary header. It must previously
have been marked exactly no-cache. The response remains immediately stale.
The slot skips the change for cookies, authorization and query strings.

The two read-only model responses also come from the pinned installation.
The slot adds its own ledger identity to exact matching responses so a
browser can verify their installation. Neither model is made cacheable.
A conflicting ledger header is preserved for refusal by the browser.

Build the profile as in [the profile run](profile-onboarding.md), then
use a fresh package directory. Run from build/dispatch-model with
CHROMIUM set to your Chromium executable.

```sh
node bootstrap/package-slot.mjs build/peer-shell-v2 --model-shell tests/peer-origin.json ed00076989cfd21b0984fd548962efbc6997f37fc5d27f404c0be99f09ef0dc8 "$JOURNEYS/build/profile-visibility.json" c20e5ee75a3d5b0e4c9d822d28be4d544ca39c08006cb75b3850fffb2af9745e c8f6ec0e899e4ca1c87d7e86b87e54603d0280c9fd9bcbb68d30fea17d4b8658
node tests/slot-peer.mjs build/peer-shell-v2 --shell --profile-fix --media
```

Expected manifest SHA-256 is
`37e57298135489b6f280532594e572b278a15ffb91adfd3c22f0173db4d5aa5a`.
The direct test checked seven exact public responses, two model bodies
and ledger headers, and five exclusions (worker, MCP manifest, preview,
cookie and bearer). The ordinary publisher package remains unchanged.

Use #27 at 7bb5cdb to reproduce [17 journeys](offline-shell.json).

```sh
node tests/slot-peer.mjs build/peer-shell-v2 --browser --capture "$JOURNEYS" --onboarding --profile-fix --media --shell
```

The offline case relays the modeled HTTPS origin to the loopback server
because the app registers the worker only over HTTPS. The browser blocks
all requests during the disconnected phase. Two fresh worker installations
served Home and Settings offline. Clearing shell data preserved an unrelated
store and local preference. In separate contexts the browser checked the
rule table and all nine component intents, rejected both planted defects,
and accepted unchanged controls on either side. 20 journeys remain open.
This is a disconnected rehearsal, with no publisher installation credit.
