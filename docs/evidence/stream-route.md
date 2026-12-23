# Stream address and transport selection

This separate child of [combined-browser](combined-browser.md) reads
[the route table](../../build/dispatch-model/models/stream-route.json)
in order. The table selects trimming and empty input handling. It tries
the file mapping first, then a query matching the configured scheme.
The query variable, field, missing record and query text all come from
the model. A matched transport failure still reaches the caller.

From build/dispatch-model with combined-browser.json built, run

```sh
node bootstrap/measured-operands.mjs --stream-route
node --expose-gc tests/stage.mjs --bundle build/stream-route.json
node tests/browsing.mjs 8000 build/combined-browser.json build/stream-route.json
node tests/stream-schedules.mjs --stream-route
node tests/stream-route.mjs --compiler
```

SHA-256 is `0a2cbf79017140c20287be59ebb82cb0d0b8bc676b2371898aa8ae7e2a38c193`
at 7,997,627 bytes. The worker is byte-identical. Apart from the browsing
model and subscription function, every top-level controller statement
matches the parent. The tests substitute the previous consumer, change a
function byte, change route precedence and exercise an alternate prefix,
variable name and missing-record policy in isolation. The tests compare
the existing reviews and grant no new approvals.

## Compare routed captures after the stream collection review

The independent collection review applies to the combined-browser parent.
Run `node tests/stream-route.mjs` to compare the eight sites separately
from the other 549 unchanged approvals. Five extraction helpers and
`store` match byte for byte. The filter changes from f89679c9 to
0b3081a0 and `tell` from e179881a to 4e2fd3b8. Both now capture the
extracted stream as `e`. The raw document is in `c`.

The test gives the raw document another subscription's address and
a conflicting title. Both images replace the original subscription,
preserve the unrelated one, store the extracted record and announce
the extracted title. Before the routed review below, the image retained 336 open callbacks.
Its 1,536 schedule and retry cases pass and detect eight alterations.

## Review of the routed stream callbacks

The earlier [collection review](stream-collection-review.md) applies
unchanged to combined-editor, combined-session and session-pins. Six
sites also match in the routed images. The filter and notification
have their own exact reviewed bodies there. Both use the extracted
record, including when the server supplies an unrelated address and
title. The route comparison requires equal approval lists after only
those two substitutions. The routed child now has 557 reviewed and
328 open callbacks.

Build the named variants with bootstrap/measured-operands.mjs and run
from build/dispatch-model

```sh
node tests/stream-collection-review.mjs
node tests/stream-route.mjs
node tests/stream-lineage.mjs
node tests/stream-schedules.mjs --stream-lineage
node tests/combined-flows.mjs
```

The [lineage test](../../build/dispatch-model/tests/stream-lineage.mjs)
lists all 19 inputs and checks each distribution digest. It changes
title selection, nested groups, list priority, destination record,
key, collection, storage, event and message together. The raw document
conflicts with the extracted record. Both the unrelated subscription
and the original state collection must survive. For each of eight
sites, altering the digest or relocating the site to normalizeTypedItem
failed. This produced 304 refusals. All six normalization, routing,
lifetime and placement callbacks stayed open on each image.

The signing reader, stage-transition and cutover builds each passed
1,536 schedules with retries and detected eight alterations. At this
review the counts fell to 195, 196 and 180 open callbacks respectively.
No distribution bytes or declarations changed.
