# Personal drawer selection and stale responses

The corrected build starts at ordered readback c02bcefe. It keeps the
ordered record and refresh helpers, guarded navigation and journey
readbacks. The [shared browser](shared-browser.md) also includes offline
recovery. These are separate comparison inputs for #8.

The [collection model](../../build/dispatch-model/models/drawer-collection.json)
chooses the list, key, stored selection, retention rule, record, query,
variable names, response path and refresh actions. A current unchecked pin
wins over a stored selection. The first installed row supplies the current
pin. Repeated incoming addresses retain their first position and last
value. On sign-out only the drawer refreshes.

The browser tracks the most recent sync and rechecks custody and signer
state after key retrieval and again after the query. An intervening direct
merge also invalidates the request. This prevents an earlier visitor's
response from replacing the drawer after a later update.

## Reproduce from build/dispatch-model

Keep the e78f20a3, aed2bfaa and 0f1db844 inputs described in
[browsing-order.md](browsing-order.md). Build [ordered-readback](journey-readback.md)
if it is missing. Set CHROMIUM to the disposable browser executable.

```sh
node --max-old-space-size=2750 bootstrap/measured-operands.mjs --drawer-collection
node tests/drawer-collection.mjs
node tests/drawer-collection-review.mjs
node --max-old-space-size=2700 tests/drawer-collection-review.mjs --compiler
```

Native and portable rebuilds produced 8,349,517 bytes, SHA-256
`207ce1816ffd020e7525606e9cde2b71f9ef29321e1c957c5b888336d940a69d`.
This adds 1,422 bytes to c02bcefe, leaving 39,090 before evidence.

Chromium executed the emitted functions with local storage and transport
substitutes. All four images agreed in 3,000 seeded sessions. In separate
overlap checks each older build allowed stale work after switching subjects,
locking, replacing custody, starting a later sync, merging directly or
locking while awaiting a key. The new build refused all six.

The review compared all unrelated browser declarations, the entire worker
and 394 reviewed callbacks. All matched. The five new drawer callbacks
remain open for independent review, down from nine in the ordered input.
477 other callbacks remain open. The verifier refused a change to each of
the four declarations and to each of three model rules.

The compiler also refused all three changes on both engines.

## Earlier refusal

At a66672c the same drawer step took d020162a as input. Its output
`9caff52fa51ad91ff4dadeda11fe4c6c295d0a062e183a73cec6f4e24935d482`
retained the dynamic pattern check. The staging command rejected
/manager-app.js at zero-based index 6 of 10 with
BRITTLE_ADMISSION_PATTERN_FORBIDDEN. Keep that image under
`build/drawer-collection-control.json` for the optional predicate comparison.
