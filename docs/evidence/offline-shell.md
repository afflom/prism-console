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

## Package handoff

The same image and request occur in three different packages. For an
operator handoff use the modeled installation command in
[publisher bridge](publisher-bridge.md) with these additional environment
variables in both the producer and browser runner.

* PRISM_PACKAGE_DIR points to the materialized package used by the slot.
* PRISM_PACKAGE_PIN is the SHA-256 of its SHA256SUMS file, reviewed independently.
* PRISM_SLOT_PIN is the operator-confirmed slot digest paired with that package.

All three must be present together. Compare the two pins against the
operator's deployment record outside the installation. Inspecting a local
package alone cannot establish which files an operator loaded. The
receipt format and slot identity stay unchanged. The verified handoff adds
requestSha256 and packageManifestSha256. Reviewers must match both on
capture and replay. The unextended interface remains available for older
installations.

```sh
node tests/package-handoff.mjs build/peer-profile build/peer-media build/peer-shell-v2
```

All three intended pairs passed. All six cross-pairs failed, as did changing
pinned.mjs, changing the slot, supplying partial package inputs and trying
to replace the private output. These checks used disposable receipt data.

## Custody and assistants

With #27 ad269d6, use the same shell package and the expanded runner.

```sh
node tests/slot-peer.mjs build/peer-shell-v2 --browser --capture "$JOURNEYS" --onboarding --profile-fix --media --shell --assistants
```

The [23-journey run](shell-custody.json) includes both request and
manifest digests. It used 46 separate contexts, seven slot restarts and
nine disposable ledger writes. The owner read confirmed the private
contact and organization and the same 160 by 160 photo in three views.
Delegated reads worked across restart and failed before grant and after
revocation. The account export preserved the original owner key. The
OAuth check required exact errors including four 400 responses and a 410.
Anonymous reads returned 401. The active agent could read its own data
before and after two unrelated namespace and inbox attempts returned 403.
Each missing receipt independently lost its journey. 14 remain incomplete.
The run used the earlier control image, without the later ownership fix.
