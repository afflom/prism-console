# Stream collection and subscription order

The optional child of [shared-browser](shared-browser.md) at `51a56416` is
`2a91b5dac45233af73586435b9cf8dd63fdcfe8ad3d86ad0cdb319d02ff3c903`.
It takes 8,350,531 bytes (+1,502), leaving 38,076 bytes before evidence.
The parent remains the input to the publisher and browser measurements.

The stream model names the nested arrays in order. A null slot emits the
containing row. It also specifies the result and missing-resource records,
lookup field, subscription key, insertion position and effects. The installed
flow checks the latest request for each trimmed address before replacing a
subscription. Superseding a request is final even when the newer read fails.
A late success cannot write storage, notify or redraw. Reads at different
addresses remain independent. Transport errors still reach their callers.

From build/dispatch-model with the parent built, run

```sh
node --max-old-space-size=2850 bootstrap/measured-operands.mjs --stream-collection
node --expose-gc --max-old-space-size=2350 tests/stage.mjs --bundle build/stream-collection.json
node tests/browsing.mjs 8000 build/shared-browser.json build/stream-collection.json
node tests/stream-collection.mjs
node --max-old-space-size=2700 tests/stream-collection.mjs --compiler
```

* Native and portable rebuilt identical bytes and passed 15 script chunks
  and 86 admission controls each. Both refused all four changed models
  with BAD_CONTROLLER_PROJECTION. The verifier refused the same edits
  and mutations of both served declarations.
* 8,000 sequential differential cases matched, including 242 successful
  subscriptions and 101 matching failures.
* Five races exercised the served code with controlled transport, storage
  and UI. Four resolver cases cover both completion orders and success or
  failure of the later read. One uses a file URL over HTTPS. Disabling the
  latest-request rule in memory reproduces the obsolete overwrite.
* Other top-level declarations and the edge shim match the parent.
  At d80ba79 with this patch, both images have the same 511 reviewed sites
  and 365 outstanding callbacks. No new callback is approved here.
  The stream adapters still require independent review.

## Overlapping requests on the combined and lock builds

With [combined-browser](combined-browser.md) and
[display-session](display-session.md) built, run
`node tests/stream-schedules.mjs` from `build/dispatch-model`.
Each image runs four groups of four requests through all 24 completion
orders and 16 success/failure combinations. Each schedule ends with a
retry. Two distinct addresses can resolve to the same catalog file.
The trimmed subscription address determines which read wins.

The oracle compares exact request arguments, pending keys, results,
rejections, rows, stored snapshots, notifications and redraws. It also
detects eight changes to the model, including a disabled latest check,
a different replacement key and swapping notification with storage.
All transports and effects are instrumented. These checks do not
classify the remaining subscription callbacks as generic.
