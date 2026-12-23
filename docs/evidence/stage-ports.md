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
