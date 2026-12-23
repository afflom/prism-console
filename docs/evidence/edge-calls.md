# Four export bindings and the event stream clock

The source model [edge-calls.json](../../build/dispatch-model/models/edge-calls.json)
names the kernel exports for claims, sessions, permissions and finalization.
The keepalive interval belongs to the event stream. It has no connection
to the release cache lifetime. The translator reads all five from the
compiler projection. No change to the public Wasm interface is needed.

This is a separate experiment on fe8d04ec from [the selection build](selection-integration.md).
The first rebuild installs the compiler change. The next rebuild uses that
compiler to emit the declaration. Both must have identical Wasm, and the
second must emit the complete model.

```sh
node bootstrap/edge-calls.mjs
node tests/edge-calls.mjs
node tests/edge-calls.mjs --portable
node tests/edge-call-inventory.mjs
node tests/call-site-comparison.mjs
node --expose-gc tests/stage.mjs --bundle build/edge-calls.json
```

The [independent review](https://github.com/afflom/prism-console/pull/8#issuecomment-7977993601)
approved the [five emitted sites](edge-calls.json) and 30 prior callbacks
for the exact 378ec355 image and module pair. The [35 approved identities](call-sites.json)
include each enclosing function. The test removes all decisions and replays
them, then checks changed names, locations, digests and three image substitutions. Both inventories
check the full consumer and reject each of five changes made simultaneously to
the library and emitted code. Both engines enforce the reviewed release and
call plans in one check to stay within the eight-check limit.

The test substitutes a distinct callable per role and a different clock in
memory to prove that the consumer reads each field. It exercises abort before
start, abort after a tick, cancellation and write failure at both intervals.
The actual compiler must refuse each of the five unauthorized model changes.

Both native and portable runs rebuilt 378ec355 exactly, refused five model
substitutions and passed the four adapter and eight stream cases. Both passed
86 stage checks. This is an intermediate image for review, with 638 application callbacks
still open. The parent selection build continues to reproduce its admission report.
