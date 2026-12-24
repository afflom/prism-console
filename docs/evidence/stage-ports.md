# Launching an app and advancing its state

The child of [reader-flow](reader-flow.md) at 0efd278a occupies 8,006,773
bytes with SHA-256
`d8ab0d0c58d304323e776ccc25df30ceafc71a0b0f1963ce3c673e92487a10f7`.
The [model](../../build/dispatch-model/models/stage-ports.json) supplies
the launch, render, resolution, receipt, reset and event arguments.
It also supplies the fallback document and stage records. Resetting to
state zero uses the requested state even if the execution reply names a
different one. The adapters still coordinate parallel calls and check
whether the page and event are current before updating visible state.

The [inventory](stage-ports-inventory.json) identifies each callback by
owner, name and digest. The 19 launch and 8 event sites remain open
for independent review alongside the 17 reader sites. All 549 previous
approvals on this branch of the browser model are unchanged. The eight
stream approvals for the separately measured combined browser do not
extend to this image. At 2988284 the child has 339 open callbacks.

Run from build/dispatch-model with reader-flow and its comparison inputs
available. The display and navigation comparisons also use historical
images.

```sh
node bootstrap/measured-operands.mjs --stage-ports
node --expose-gc tests/stage.mjs --bundle build/stage-ports.json
node tests/stage-commit.mjs --stage-ports
node tests/stage-commit.mjs --stage-ports --compiler
node tests/browsing.mjs 8000 build/reader-flow.json build/stage-ports.json
node tests/reader-inventory.mjs --stage-ports | cmp - ../../docs/evidence/stage-ports-inventory.json
node tests/installed-intents.mjs --stage-ports
node tests/browsing-overlap.mjs --stage-ports
node tests/reader-display.mjs --stage-ports
```

Both engines reproduced 15 chunks and checked 86 admission cases each.
All 8,000 paired sessions agreed. The Chromium fixture checked 163
listeners and 33 row controls, rejected 95 omissions and attributed 315
faults. The child had zero stale updates in 15 navigation overlaps.
Each of 11 images passed ten display cases and refused twenty substitutions.
These checks use isolated inputs and grant no publisher acceptance.

## Combined reader, editor and account build

Start from the [combined flows](combined-browser.md#combined-reader-editor-and-account-flows)
at c1194cc9. Keep the separate d8ab0d0c for comparison. Both engines built
8,029,953 bytes with SHA-256
`7204f2e76392625660c3acf584fcddff9ba4ed59626ad6a1a1f6498873efeb87`.
That leaves 358,654 bytes before evidence. Both engines reproduced 16
script chunks and passed 86 admission checks each.

```sh
node bootstrap/measured-operands.mjs --combined-ports
node --expose-gc tests/stage.mjs --bundle build/combined-ports.json
node tests/stage-commit.mjs --combined-ports
node tests/reader-inventory.mjs --combined-ports
node tests/browsing-overlap.mjs --combined-ports
node tests/installed-intents.mjs --combined-ports
node tests/reader-display.mjs --combined-ports
node tests/browsing.mjs 8000 build/combined-flows.json build/combined-ports.json
node tests/reader-options-check.mjs
```

The runtime matches c1194cc9 after replacing its browsing model and the
corresponding compiler guard. All 56 reader sites match d8ab0d0c. The
full comparison preserved 557 approvals and 315 open callbacks at the
time of integration. No new classification is inferred from these tests.
J-13 identified 326 individual registration changes. All 15 overlaps
finished without a stale update. The six test entry points reject unknown,
duplicate and conflicting image selectors before starting a browser or
loading an image. The command checks exercise 18 invalid selections.
All 8,000 paired sessions agreed. The integrated image passed ten
display cases and refused twenty substitutions.

## Pending replies across signer changes

The combined-ports child `--reader-session` occupies 8,031,801 bytes
with SHA-256
`1638ad93aa9a87d2f4b65af26700d7ee5d173b4d4cb074dceca9cde7bd57cf51`.
Reader, launch and event operations capture the signer and credential
before awaiting results. A change observed by the drawer also revokes the
navigation ticket, including a lock followed by a return to the same
identity. This guards pending updates. It does not purge browser history
or revoke requests already sent.

```sh
node bootstrap/measured-operands.mjs --reader-session
node --expose-gc tests/stage.mjs --bundle build/reader-session.json
node tests/stage-commit.mjs --reader-session
node tests/installed-intents.mjs --combined-flows
node tests/installed-intents.mjs --combined-ports
node tests/installed-intents.mjs --reader-session
node tests/browsing-overlap.mjs --reader-session
node tests/reader-display.mjs --reader-session
node tests/browsing.mjs 8000 build/combined-ports.json build/reader-session.json
```

In isolated Chromium a delayed synthetic resolveResource reply changed
the document, history and visible stage after switching subjects on both
c1194cc9 and 7204f2e7. All three stayed clean on 1638ad93. The separate
handler test rejected 18 delayed successes and failures across subject,
lock and credential changes. There were no stale writes in 15 navigation
overlaps. Both engines passed 16 chunks and 86 admission cases each.
The initial comparison preserved all 557 approvals and 315 open callbacks.
All 8,000 paired sessions agreed. Both compiler engines also rejected all five altered stage models on the 7204f2e7 parent.

## Clear the reader and check before sending

Build `--reader-reset` from 1638ad93. SHA-256
`ae4a084b4742f75bac480a939b57bee43378178a3391f521d3f2d2d9ccb5c241`
covers 8,032,509 bytes. A change of signer observed by the drawer now
removes the document, app stage, address, proof, pill and navigation
history. The reader shows the start links. A key lookup finishing after
a navigation or identity change can no longer send the old request.
The local fallback checks HTTP success before parsing JSON.

```sh
node bootstrap/measured-operands.mjs --reader-reset
node --expose-gc tests/stage.mjs --bundle build/reader-reset.json
node tests/installed-intents.mjs --reader-session
node tests/installed-intents.mjs --reader-reset
node tests/stage-commit.mjs --reader-reset
node tests/reader-flow.mjs --reader-reset
node tests/browsing-overlap.mjs --reader-reset
node tests/reader-display.mjs --reader-reset
node tests/browsing.mjs 8000 build/reader-session.json build/reader-reset.json
```

The 1638ad93 control still sends after lock, subject change and newer
navigation. The new child stops all three and keeps the same-key case.
The reader test accepts a successful local copy and rejects a 404 without
parsing its body. Both engines passed 16 chunks and 86 admission cases.
All 8,000 paired sessions with successful HTTP fixtures agreed. The
18 delayed handlers and 15 navigation overlaps passed. The callback
comparison retained 557 approvals with 315 open.

## Select the reader action from the model

Build `--reader-actions` from ae4a084b. The [ordered rules](../../build/dispatch-model/models/reader-actions.json)
select the first matching tab and condition. The matching action can launch,
show an existing stage, show source or list links. A nonmatching tab keeps
the normal document view. The reader test switches the same tab between
three actions and verifies the current-stage condition.

```sh
node bootstrap/measured-operands.mjs --reader-actions
node --expose-gc tests/stage.mjs --bundle build/reader-actions.json
node tests/reader-flow.mjs --reader-actions
node tests/reader-flow.mjs --reader-actions --compiler
node tests/reader-inventory.mjs --reader-actions
node tests/stage-commit.mjs --reader-actions
node tests/reader-display.mjs --reader-actions
node tests/installed-intents.mjs --reader-actions
node tests/browsing-overlap.mjs --reader-actions
node tests/browsing.mjs 8000 build/reader-reset.json build/reader-actions.json
```

SHA-256 `a67fd8eb79edd707a5d00e9c6923396a3f3c39d6c5e463cc2fc06661bf5232c9`
covers 8,032,957 bytes. Both engines passed 16 chunks and 86 checks.
Only the outer renderBrowserSurface changed in the reader inventory.
The 12 display reviews and 557 approvals across the image were unchanged.
315 callbacks remain open for independent review.

## Check the navigation owner independently of the drawer

Start from reader-actions at a67fd8eb. The `--reader-owner` build is
8,034,997 bytes with SHA-256
`9b0920a0a5de29159a560c85a4247cc49bd34400378dcd3c893252b8941ca44d`.
The [owner check](../../build/dispatch-model/src/reader-owner.js)
uses the signer and credential captured by the current navigation.
It runs on reader operations, completion and drawer refresh. A late drawer
refresh therefore cannot discard a newer page on the basis of an old drawer
snapshot. A completed public document can survive the first certificate
for the same credential. A pending navigation drops the old document
before a tab can display it under a different address.

```sh
node bootstrap/measured-operands.mjs --reader-owner
node --expose-gc tests/stage.mjs --bundle build/reader-owner.json
node tests/installed-intents.mjs --reader-actions
node tests/installed-intents.mjs --reader-owner
node tests/stage-commit.mjs --reader-owner
node tests/reader-flow.mjs --reader-owner
node tests/browsing-overlap.mjs --reader-owner
node tests/reader-display.mjs --reader-owner
node tests/browsing.mjs 8000 --reader-owner build/reader-actions.json build/reader-owner.json
```

Chromium reproduced the stuck wait card and delayed clearing on the
parent. The child returned to the start links after simulated loss of
authorization, enrollment and startup key loading. A later drawer refresh
preserved the new document. The first certificate and pending tab tests
also passed. The harness changes identity state directly and uses controlled
replies. It does not perform a live enrollment.

Of 8,000 pairs, 345 app launches changed. In each case the address
differed from the prior page. Replaying the parent with only that document
and app stage removed reproduced the full child trace for every difference.
Both engines passed 16 chunks and 86 checks. All 18 late success and
failure cases and 15 overlaps passed. The 557 prior approvals stayed
unchanged. The new owner check is unreviewed, bringing the open count
to 316.

## Give media previews their own navigation ticket

From reader-owner at 9b0920a0, build the separate reader-media image.
Its SHA-256 is
`b689766bc5afce53cf401b25bdbdc158b5b20f34cce0951e8fb6af95ead2593b`
and its size is 8,035,399 bytes. The enrollment parent is unchanged.

```sh
node bootstrap/measured-operands.mjs --reader-media
node --expose-gc tests/stage.mjs --bundle build/reader-media.json
node tests/installed-intents.mjs --reader-owner
node tests/installed-intents.mjs --reader-media
node tests/stage-commit.mjs --reader-media
node tests/reader-flow.mjs --reader-media --compiler
node tests/browsing-overlap.mjs --reader-media
node tests/reader-display.mjs --reader-media
node tests/reader-inventory.mjs --reader-media
```

A media preview supersedes any pending fetch and discards the old app stage.
It records the current signer and key, even when opened before the first
page. A row can come from a credentialed list, so supplied documents and
media both clear on loss of authorization. This conservative choice may
also clear a public row on a 401. The first certificate still preserves a
completed public page.

Chromium reproduced all seven failures on 9b0920a0 and passed all seven
on b689766b. These cover first preview followed by lock, account switch
or 401, lock after an earlier lock and unlock, a supplied row after a
401, and both successful and failed late fetches. The harness controls
identity and network responses. It checks the address, document and
Source after clearing. No live credentials are involved.

Of the [17 independently reviewed sites](https://github.com/afflom/prism-console/pull/8#issuecomment-8007965050),
16 retain the same bytes and enclosing functions on the successor.
The [follow-up review](https://github.com/afflom/prism-console/pull/8#issuecomment-8008497935)
approved openBrowserUri, renderMediaStage and drawerRequest.reader on
b689766b. The display test checks 29 sites and rejects 58 substitutions
or moves. The inventory checks that the 19 launch and eight event sites
remain open and unchanged. There are now 575 local approvals and 298
open sites on this image. These counts alone cannot demonstrate release
eligibility.

## Replay the remaining launch and event decisions

Run `node tests/stage-commit.mjs --reader-media` for the pinned image
above. The [behavior replay](../../build/dispatch-model/tests/stage-port-behavior.mjs)
loads the emitted launch and event functions and changes one stage port
at a time in memory. Each of the 29 settings must change the observed
request, response selection, state or display as specified. A second
comparison switches the next-state fields, log length, messages and
the order of observation and display. Reset still selects the requested
state even when the executor supplies another result.

These comparisons use controlled transport and verification replies.
They exercise how the adapters consume a model. They do not demonstrate
a graphical edit or acceptance of an altered source. Run the separate
`node tests/stage-commit.mjs --reader-media --compiler` check for the
compiler's refusal of changed models.

The launch adapter starts render, execution and optional lookup together.
A failed lookup becomes a missing document. The event adapter selects
reset for a non-null reset argument and otherwise advances. The model
supplies the fields and values for both paths. The adapter also checks
current navigation and credential ownership before applying a result.
These responsibilities remain visible for independent review. No local
classifications change from this replay.

### Independent review of launch and event adapters

On the media reader b689766b, 23 of the 27 stage sites have a specific
host or model operation. Navigation and signer guards discard stale
work. The key lookup must occur once in each of the two enclosing
functions. The display operations clear stale page state, set the
modeled tab, address and wait text, and update the pill and bounded
log. The transport operations forward modeled arguments. The checks,
receipt cleanup, fallback document, stage record and event projection
use the existing stage rules. This review binds the callback bodies
and owners on the three pinned images. It changes no served bytes.

Four sites stay open. The launch function sequences launch and check
and handles their failures differently. Its run function selects which
calls start together, and the lookup handler turns a failure into a
missing document. The outer event function decides whether to advance
or reset. Approval of an inner operation does not approve those choices.

With the pinned build files in build/dispatch-model/build, run from
build/dispatch-model

```sh
node tests/reader-inventory.mjs --reader-media
node tests/stage-commit.mjs --reader-media
node tests/signing-flows.mjs --reader-signing
node tests/namespace-page.mjs
```

The media reader replay checked 29 stage ports and suppressed 18 late
responses. The inventory retained three open launch sites and one open
event site. The combined reader and signing build d8319ec2 rejected
all 46 stage substitutions (body hash and position for each site),
72 signing substitutions and 16 changed functions. The local verifier
now reports 235 open callbacks on this build, down from 258. The
separate namespace-page build d2edc577 retained the same approvals.
These results do not change the runtime declaration or authorize release.

For integration, the same d8319ec2 review has 15 groups with remaining
sites. The five largest contain 171 of the 235. Check the existing workflow variants
before writing new handlers. Counts measure sites still to classify,
including generic helpers, and do not measure features needed for cutover.

| Controller entry | Sites |
| --- | ---: |
| recordAccountAction | 59 |
| rebuildWorkspace | 44 |
| runCrossOsUserInteropCheck | 30 |
| roleLabel | 20 |
| ISSUER | 18 |
| renderHome and APP_STREAM_TYPES | 14 each |
| browserSamples | 9 |
| renderBootstrapAnchorHtml | 6 |
| renderBrowserSurface, ensureLocalCustodyKey, delegationResults, INTEROP and serveGraphPreview | 4 each |
| runKernelRequest | 1 |

To recompute for the exact parent, run from build/dispatch-model

```sh
node --input-type=module <<'NODE'
import {readFileSync} from 'node:fs';
import {runtimeReview} from './verifier/runtime-interface.mjs';
const {bundleSha256,decisions}=runtimeReview(JSON.parse(readFileSync('build/reader-signing.json')));
console.log(bundleSha256,decisions.counts);
for(const {entry,library,mixed} of decisions.modelTargets)if(library+mixed)console.log(entry,library+mixed);
NODE
```

### Stage plan on the combined signing reader

This separate variant keeps d8319ec2 available for review. Its
[plan](../../build/dispatch-model/models/stage-plan.json) supplies the
start and verification flows, current failure display, parallel jobs,
optional lookup fallback and event selection. Comparing reset with itself
uses the rule interpreter's non-null equality, so zero is a reset and
absence advances. The controller retains the navigation and custody
checks. Only the two stage declarations and the projected browsing model
changed in the browser. No new callback approvals were assigned.

Restore reader-signing.json from #27 at 844ef56 with
`node tests/shared-browser-fixture.mjs --reader-signing`. Copy it to
build/ here. The broader stage test also uses the existing
stream-collection.json baseline. From build/dispatch-model run

```sh
node bootstrap/measured-operands.mjs --stage-plan
node tests/stage-commit.mjs --stage-plan
node tests/stage-commit.mjs --stage-plan --compiler
CHROMIUM=/usr/bin/chromium node tests/installed-intents.mjs --stage-plan
```

The variant is 8,069,525 bytes with SHA-256
`1979e06385122dc48b65ecbc303bd885a62d5e229861ed898ee7084a73bdfbbc`.
The test holds three requests before releasing any of them, reverses
dispatch, changes the lookup to required, changes failure display and
propagation, overrides reset and omits the two flows in memory. The 29
port checks and 18 late responses still pass. Chromium checked 163
listeners, 33 row controls, 95 omissions and 315 attributed faults.

Kevin's refusal case is covered by the launch and event checks in the
plan. Both check the tool envelope, executed status and URI. Launch
requires a model identifier. The event requires the open app's model
identifier. Six launch cases fail before the history update. Twelve
event and reset failures leave the previous state, execution, controls
and log intact. Both emitted click listeners surfaced the refusal at
the notification boundary. These are controlled reply tests.

Of the 616 prior approvals, 615 still match by owner, body and category.
The event run transport changed to check the raw envelope and lost its
approval. The 236 open callbacks include that site and the four stage
decisions awaiting independent review. The event apply and launch stage
bodies retain their exact approvals. Counts use the c96b42c parent.

### Installed application refusal and recovery

Run `CHROMIUM=/usr/bin/chromium node tests/personal-launch.mjs --stage-plan`.
The [12 outcomes](stage-plan-launch.json) used the actual controller
and kernel of 1979e063 in intercepted Chromium. A new local owner
enrolled, saved a private profile and published a private application.
The harness separately resolved the published model and compiled it via
prism_compile to check the running WASM and its receipt against the
persisted application. The original draft precedes publication and does
not give the same executable digest.

For the dock, home, drawer, SCM, reader and app tab, substituting an
isError reply for the run result displayed a refusal and produced no
frame. Each clean launch opened one sandboxed frame. The verified
442-byte program advanced from Unbound to Bound and reset to Unbound.
The dock case also substituted refused event and reset replies. The
notification feed showed both failures, while the previous stage text,
buttons and frame contents remained usable for the subsequent transition.
These fixture faults change responses only. All credentials, ledger
changes and browser traffic stayed local.

The 1979e063 compiler run refused all eight altered inputs on both
engines with BAD_CONTROLLER_PROJECTION. It changed each flow selector,
removed the failure display, reversed parallel order, removed optional
lookup recovery, changed reset selection, dropped the media envelope
check and dropped the previous execution's model comparison. No altered
plan was admitted. This result uses the original stage-plan variant.

### Recovering from an unavailable transition

On the same d8319ec2 parent, 76d0fba adds a separate variant.
Both engines produced 8,070,041 identical bytes with SHA-256
`2f992d5b608a1777fd0e3adc7128f470c92aebb4399c93e5e6d2119dc39e009d`.
From build/dispatch-model with reader-signing.json in build, run

```sh
node bootstrap/measured-operands.mjs --stage-transition
node tests/stage-commit.mjs --stage-transition
node tests/stage-commit.mjs --stage-transition --compiler
node tests/installed-intents.mjs --stage-transition
node tests/personal-launch.mjs --stage-transition
```

The advance rule requires a safe integer at least zero. An executed
reply can still have nextState equal to -1 with no nextStateName.
The [Chromium run](stage-transition-launch.json) used a private 459-byte
program whose first event releases a bound object. In Unbound, release
returned exactly that unavailable result on all six launch routes. The
notification named the event and state. The frame, controls and history
stayed intact. Binding succeeded next. Reset selected the requested
state zero even when execution of the default event returned -1.

Nine invalid advances preserved the prior execution in the emitted
controller test. A valid transition to zero and reset at zero succeeded.
Both compiler engines refused removing the guard, lowering its minimum
to -1 and emptying its notice with BAD_CONTROLLER_PROJECTION. The old
1979e063 and 9cd89c0f builds remain reproducible with their earlier
behavior. This test does not approve the changed run adapter.

### Independent review of the missing-transition build

[Kevin’s replay](https://github.com/afflom/prism-console/pull/8#issuecomment-8010415856)
checked refusal, retry from zero, valid transitions, reset, custody
changes and 5,000 randomized schedules on 2f992d5b. The five exact
sites are the launch and step controllers, the parallel operation
interpreter, its lookup fallback and the event transport. The old
transport is removed before matching its replacement. The model
selects the lookup fallback and the target check. An invented
nonnegative integer outside the state map would pass this check.
The kernel obtains real targets from its own map.

After 1a676a4 the stage-commit test with --stage-transition matched
660 reviewed sites, with 191 open. Moving any of those five callbacks
under the other controller or changing its body digest failed in all
ten controls. The --stage-plan run retained 196 open sites and
--reader-media retained 267. Neither received the new five reviews.
These are local review counts and confer no publisher acceptance.
