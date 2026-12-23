# Enrolled browser measurements before and after peer revocation

[Run record](peer-measurements.json) for the combined issuer and browser
checks build from #8 at efd343a. Supply those bytes to this branch.
From `build/dispatch-model` with Chromium installed, run

```sh
node --max-old-space-size=2420 tests/cross-os-identity.mjs --measurements \
  --bundle build/issuer-browser-checks.json --evidence build/peer-run.json
jq '{bundleSha256,kernelSha256,scope,browserEngine,node,probes,review}' build/peer-run.json
```

Chromium loads the supplied workspace through an intercepted origin.
The ledger is in memory. Each of the three authorities runs in its own
loopback process. The browser enrolls a disposable account, publishes
a private profile, clears local preferences and reloads. It uses the
onboarding assistant test to exercise a delegated read, a forbidden
namespace and revocation before running the built-in suite twice.

The first run passed 31 of 37 journeys including all 26 probes. Revoking
the peer grant in the same page withdrew J-14 and its dependent J-13
diagnostic. Account, profile and assistant readbacks still passed.
The verifier checks the exact inventory and replays raw measurements
before discarding the private values. In each run it rejected six changes
covering the peer response, diagnostic, privacy, revocation, duplicate
row and overall verdict. The separate identity matrix exercises both
kernel engines and Chromium. Browser measurements use the native engine.

The suite correctly withheld an overall pass. J-24 lacked a confirmed
release preview and approval. The session did not perform the private
draft, personal publication, app launch, release handoff or real provider
journeys. The J-26 through J-28 probes and the execution journeys with
the same numeric prefixes have different IDs. This run does not establish
publisher acceptance, durable storage or a live provider login.

## Private publication and application launch

Repeat the command above with `--personal` and a fresh evidence path.
The [extended record](peer-personal.json) used 5f55d2ca. The enrolled
holder stored a draft, signed a private namespace commit, reloaded,
pinned the app and ran its bind action. The returned model matched the
published model. The sandbox had no privileges, the media matched the
verified receipt and the application reached Bound. The system revision
and version stayed unchanged. The test blocks service worker scripts at
the network boundary because Playwright's injected blocker reads
navigator.serviceWorker in opaque frames. Chromium reported no page errors.

The active run passed 33 of 37 journeys and all 26 public probes. After
revocation J-13 and J-14 withdrew success, leaving 31 journeys and 25
probes passing. Both runs executed 34 journeys and refused eight altered
records each, including a missing seal and an unverified media receipt.
J-24 failed. J-26 durable handoff, J-29 release handoff and J-32 provider
linking were absent. This in-memory fixture does not establish hosted
acceptance.

## Private draft across a real graph promotion

Use the [live continuity build](https://github.com/afflom/prism-console/blob/7fdcb98/docs/evidence/live-version-review.md)
from #8. The [public projection](peer-graph.json) contains the diagnostic
steps and counts. Credentials and raw draft receipts remain in memory.

```sh
node --max-old-space-size=2520 tests/cross-os-identity.mjs --measurements \
  --personal --graph --bundle build/live-continuity.json --evidence build/peer-graph-run.json
jq '{bundleSha256,kernelSha256,scope,browserEngine,node,probes,review}' build/peer-graph-run.json
```

The test directory issued contributor scope to the enrolled browser key.
The holder stored a private sealed draft against 1.52.0. Two other
disposable keys proposed, approved and promoted a separate change on
the same in-memory ledger. At 1.53.0 the holder published a personal
application and confirmed the rebase. The driver replayed the promoted
operations from the original revision, rejected a missing link and
changed operation, and checked the distinct draft and queue receipts.
It found one 1.54.0 proposal with the reviewed operations and confirmed
the draft's dismissal. The 1.54.0 proposal stayed queued.

Two runs reproduced 34 passes out of 37. The active and revoked checks
each rejected 12 substitutions. Revocation withdrew J-13 and J-14,
leaving 32 passes. MJ-38 checked workspace 1.53.0 on direct GraphQL
and MCP while retaining the installed 1.52.0 checkpoint specification.
J-24 failed without the approval driver. J-29 and J-32 were missing.
These runs use disposable authorities and do not certify a hosted ledger.

## Approval and preview after promotion

Use [live-preview from #8](https://github.com/afflom/prism-console/blob/700889c/docs/evidence/live-version-review.md#preview-after-a-graph-promotion).
The [public projection](peer-graph-approval.json) retains the order of
the signing operations and the browser measurements.

```sh
node --max-old-space-size=2520 tests/cross-os-identity.mjs --measurements \
  --personal --graph --approval --bundle build/live-preview.json --evidence build/peer-preview-run.json
jq '{bundleSha256,kernelSha256,scope,browserEngine,node,probes,review}' build/peer-preview-run.json
```

After promotion and rebase the real preview response carried the
candidate UUID and revision. Two signatures verified. One hidden
approval read caused a refusal before retry. The driver intercepted
deployment. The active run passed all 35 exercised journeys, including
J-24. With the peer revoked only J-14 and its J-13 aggregate failed.
Both runs rejected 17 alterations each. J-29 and J-32 were absent
from both runs. The ledger and keys were disposable.

## Signed persistence on the offline title build

Use the [51b916f5 build](https://github.com/afflom/prism-console/blob/4ea180a/docs/evidence/live-version-review.md#combined-and-editable-offline-view)
from #8 and a Node build with SQLite. Run from build/dispatch-model.

```sh
node --max-old-space-size=2520 tests/cross-os-identity.mjs --measurements \
  --personal --graph --approval --durable --bundle build/edge-response.json \
  --evidence build/peer-sqlite-run.json
jq '{bundleSha256,kernelSha256,scope,browserEngine,node,persistence,probes,review}' build/peer-sqlite-run.json
```

The [public projection](peer-persistence.json) records three restarts
of the private SQLite ledger. The driver routes ledger requests locally
to publisher/storage.mjs and delays one approval index read. The first
restart follows promotion, the second follows private publication and
the last follows peer revocation. After closing the writer, a separate
read-only process verified all 6, 9 and 15 signed entries respectively,
including the statement identifiers, index tags and body digests. A
one-bit signature change failed for each entry. The writer refused
a substituted ledger ID on every reopen and returned the original
bytes for every entry when reopened with the correct ID.

The active and revoked results match the in-memory run on the same
image, including 17 rejected alterations per run. The approval log
index differs because the private publisher uses its own sequence.
All 35 exercised journeys passed with the peer active. Revocation
failed J-14 and its J-13 aggregate. This uses local transport and
disposable authorities. J-29 and J-32 are absent. No hosted verdict
or release authorization follows from these observations.

## Combined platform and live preview

Repeat the durable comparison on the [combined build](https://github.com/afflom/prism-console/blob/bc4d1b5/docs/evidence/compiler-parts.md).

```sh
node --max-old-space-size=2520 tests/cross-os-identity.mjs --measurements \
  --personal --graph --approval --durable --bundle build/combined-live.json \
  --evidence build/peer-combined-live.json
node tests/combined-peer-review.mjs
```

On Chromium 156.0.8078.79 and Node v24.22.3, the public observations
matched [the previous run](peer-persistence.json) exactly except for
the bundle and kernel hashes. The comparison checks those hashes
separately and allows browser and Node versions to vary. It rejects
a missing hash, persistence record, probe set or review. This covers
35 of 37 journeys with the peer active and 33 after revocation. The
provider and signed successor journeys still require independent runs.

## Same image as the HTTPS provider runner

Use the [combined projection](browser-journeys.md#combined-platform-projection-for-the-provider-run)
from 6d0bb02f. After verifying its installed digest and private ledger, run

```sh
node --max-old-space-size=2520 tests/cross-os-identity.mjs --measurements \
  --personal --graph --approval --durable --combined-live-origin \
  --bundle build/publisher-combined-bound.json --evidence build/peer-installed-live.json
node tests/combined-peer-review.mjs --combined-live-origin
```

The browser used the exact ed96eadf distribution served by the J-32
preflight. This separate replay used another disposable SQLite ledger
through the worker's private service binding. It rejected any public
ledger request. It held back one approval index entry and verified 6,
9 and 15 signed entries after separate restarts. The 26 active and 25
revoked probes matched the earlier observations, including 35 of 37
journeys active, 33 after revocation and 17 rejected alterations per run.
The comparison pins the origin, both distributions, kernel and scope.
It compares the persistence, probes and review with peer-persistence.json.
The preflight and browser replay share bytes, with separate authorities
and ledgers. J-29, the real Google step and release admission remain open.

### Account views with browser probes

Use the [#8 combined build](https://github.com/afflom/prism-console/blob/54c0e8f/docs/evidence/account-views.md)
as build/combined-account-views.json.

```sh
node tests/cross-os-identity.mjs --measurements --personal --graph --approval --durable \
  --bundle build/combined-account-views.json --evidence build/peer-combined-account-views.json
node tests/combined-peer-review.mjs --combined-account-views
```

The distribution 5a7c0e23 with kernel 724c5599 produced the same public
observations as the baseline. SQLite retained 6, 9 and 15 entries across
the three restarts. The active account passed 35 of 37 journeys with
26 probes. After revocation, 33 passed with 25 probes. Each run rejected
17 alterations. The disposable installation cannot establish the real
Google or successor results. Private run records stay local.

### Issuer transport and the isolated operator image

Use the separate e78f20a3 and d5e40d05 files in the
[operator procedure](browser-journeys.md#disposable-issuer-transport-for-the-operator-review).

```sh
node tests/cross-os-identity.mjs --measurements --personal --graph --approval --durable \
  --bundle build/issuer-transport.json --evidence build/peer-issuer-transport.json
node tests/combined-peer-review.mjs --issuer-transport
node tests/cross-os-identity.mjs --measurements --personal --graph --approval --durable \
  --bundle build/publisher-issuer-transport-bound.json --combined-live-origin --evidence build/peer-installed-issuer.json
node tests/combined-peer-review.mjs --issuer-transport-origin
```

The two separate runs agreed with the public baseline. Each SQLite
ledger retained 6, 9 and 15 entries across restarts. Chromium recorded
26 active probes with 35 of 37 journeys and 25 revoked probes with
33 of 37 journeys. The negative observations agreed across the native,
portable and browser paths. J-29 and J-32 remain open. The reviewer
checks each bundle and kernel separately. Only the isolated record
also binds the parent digest and bridge.test origin. The records stay
local because they include private run data.

### Shared browser with corrected readbacks

Use the [candidate and isolated installation](browser-journeys.md#shared-browser-installation-and-provider-checks).
The runs have separate disposable databases. Keep the full reports private.

```sh
node tests/cross-os-identity.mjs --measurements --personal --graph --approval --durable \
  --bundle build/shared-browser.json --evidence build/peer-shared-browser.json
node tests/combined-peer-review.mjs --shared-browser
node tests/cross-os-identity.mjs --measurements --personal --graph --approval --durable \
  --bundle build/publisher-shared-browser-bound.json --combined-live-origin --evidence build/peer-installed-shared.json
node tests/combined-peer-review.mjs --shared-browser-origin
```

Node 24.22.3 and Chromium 156.0.8078.79 matched the public baseline on
both inputs. Each active peer passed 26 probes and 35 of 37 journeys.
Each revoked peer passed 25 probes and 33 of 37 journeys. SQLite retained
6, 9 and 15 entries through the three restarts. The retained member on
b2414887 separately passed all 26 public probes, with 63 enrollment
responses, three restarts and no off-ledger reads. The signed handoff
and two real provider proofs remain outstanding.

### Combined browser after the kernel size reduction

From #27 with the combined fixture restored, use separate SQLite ledgers
for the candidate and installation. Keep the private run records local.

```sh
node tests/cross-os-identity.mjs --measurements --personal --graph --approval --durable \
  --bundle build/combined-browser.json --evidence build/peer-combined-browser.json
node tests/combined-peer-review.mjs --combined-browser
node tests/cross-os-identity.mjs --measurements --personal --graph --approval --durable \
  --bundle build/publisher-combined-browser-bound.json --combined-live-origin --evidence build/peer-installed-combined-browser.json
node tests/combined-peer-review.mjs --combined-browser-origin
export PRISM_DISPOSABLE_IMAGE_SHA256=433f5b29623504bf87271cf7913281c75d7112aa610333360ffa51247e1ba89f
node tests/retained-identity.mjs "$PWD" --browser-checks --all-probes --combined-browser
```

The public outcomes and SQLite checks matched the baseline on 72effce9
and 433f5b29 using Node 24.22.3 and Chromium 156.0.8078.79.
The retained-profile run passed on the installation. The signed peer
matched the expected remote identity. The negative controls received
no verified verdict. These are local disposable sessions.

### Combined signing reader and isolated founding installation

Restore [the signing image and review.test package](browser-journeys.md#combined-signing-reader-for-founding-access)
in build/dispatch-model. Keep the private measurement transcripts local.

```sh
export CHROMIUM=/usr/bin/chromium
node tests/combined-inventory.mjs --reader-signing
node tests/cross-os-identity.mjs --measurements --personal --graph --approval --durable \
  --bundle build/reader-signing.json --evidence build/peer-reader-signing.json
node tests/combined-peer-review.mjs --reader-signing
node tests/cross-os-identity.mjs --measurements --personal --graph --approval --durable \
  --bundle build/publisher-signing-review.json --combined-live-origin --evidence build/peer-installed-reader-signing.json
node tests/combined-peer-review.mjs --reader-signing-origin
export PRISM_DISPOSABLE_IMAGE_SHA256=2ba3524f17974a9bb0f27667cfafd13f704c577ff9b037ce17f6a60ace284402
node tests/retained-identity.mjs "$PWD" --browser-checks --all-probes --reader-signing
```

The two inventories passed with eight mismatches refused. Only the exact
installation pin permits the review.test J-23 client. The independent
comparisons against the public baseline passed on Node 24.22.3 and
Chromium 156.0.8078.79. On both d8319ec2 and 2ba3524f the active peer
passed 26 probes and 35 of 37 journeys. Revocation yielded 25 probes
and 33 of 37 journeys. The SQLite service reopened with six, nine and
15 entries. The retained profile passed all 26 probes. J-29 and J-32
require separate handoff and provider evidence. This is a disposable
comparison with no production sign-in.

### Enrollment and its isolated installation

Restore the [enrollment package](browser-journeys.md#combined-enrollment-installation-and-provider-preflight).
Keep both raw transcripts local.

```sh
export CHROMIUM=/usr/bin/chromium
node tests/combined-inventory.mjs --enrollment
node tests/cross-os-identity.mjs --measurements --personal --graph --approval --durable \
  --bundle build/enrollment.json --evidence build/peer-enrollment.json
node tests/combined-peer-review.mjs --enrollment
node tests/cross-os-identity.mjs --measurements --personal --graph --approval --durable \
  --bundle build/publisher-enrollment-review.json --combined-live-origin --evidence build/peer-installed-enrollment.json
node tests/combined-peer-review.mjs --enrollment-origin
export PRISM_DISPOSABLE_IMAGE_SHA256=f57cd66fc0484dbfad343d9dedc5bc23eb9d638223954d7cc6a046f123135403
node tests/retained-identity.mjs "$PWD" --browser-checks --all-probes --enrollment
```

Both 3eb80adf and f57cd66f matched the independent baseline using
Chromium 156.0.8078.79 and Node 24.22.3. Active peers passed 26 probes
and 35 of 37 journeys. Revoked peers passed 25 probes and 33 journeys.
The durable service reopened SQLite at six, nine and 15 entries.
The retained profile passed all 26 public probes after three restarts.
These isolated results cover neither delegated submission nor live
provider authentication.

### Shared enrollment worker and isolated installation

Use the [shared enrollment installation](browser-journeys.md#shared-enrollment-installation).
Keep both raw peer transcripts local.

```sh
export CHROMIUM=/usr/bin/chromium
node tests/combined-inventory.mjs --shared-enrollment
node tests/cross-os-identity.mjs --measurements --personal --graph --approval --durable \
  --bundle build/shared-enrollment.json --evidence build/peer-shared-enrollment.json
node tests/combined-peer-review.mjs --shared-enrollment
node tests/cross-os-identity.mjs --measurements --personal --graph --approval --durable \
  --bundle build/publisher-shared-enrollment-review.json --combined-live-origin --evidence build/peer-installed-shared-enrollment.json
node tests/combined-peer-review.mjs --shared-enrollment-origin
export PRISM_DISPOSABLE_IMAGE_SHA256=e24d805dc48d7cbecf7556a88c5885ac3d7fe326a3b99eec96cb8a5206bc7bac
node tests/retained-identity.mjs "$PWD" --browser-checks --all-probes --shared-enrollment
```

Chromium 156.0.8078.79 and Node 24.22.3 matched the baseline on
5c182ab6 and e24d805d. Active access covered 26 probes and 35 of 37
journeys, revoked access 25 probes and 33 of 37. Both SQLite ledgers
reopened at six, nine and 15 entries. The retained profile passed 26
of 26 public probes after three restarts and 63 ledger responses. These
disposable tests leave J-29 submission and J-32 verified linking open.
