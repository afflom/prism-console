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
