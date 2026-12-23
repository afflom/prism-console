# Personal drawer selection and stale responses

This compatibility build starts at ordered-readback d020162a on #8.
It keeps the ordered record and refresh helpers, guarded navigation and
journey readbacks. It also inherits the parent's dynamic pattern check,
so it is unsuitable for submission. Neither this build nor the other
three browser inputs in this comparison carry release approval.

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

Native and portable rebuilds produced 8,348,589 bytes, SHA-256
`9caff52fa51ad91ff4dadeda11fe4c6c295d0a062e183a73cec6f4e24935d482`.
This adds 1,422 bytes to d020162a, leaving 40,018 before evidence.

Chromium executed the emitted functions with local storage and transport
substitutes. All four images agreed in 3,000 seeded sessions. In separate
overlap checks each older build allowed stale work after switching subjects,
locking, replacing custody, starting a later sync, merging directly or
locking while awaiting a key. The new build refused all six.

The review compared all unrelated browser declarations, the entire worker
and 371 reviewed callbacks. All matched. The five new drawer callbacks
remain open for independent review, down from nine in the ordered input.
498 other callbacks remain open. The verifier refused a change to each of
the four declarations and to each of three model rules.

The compiler also refused all three changes on both engines. Run
`node --expose-gc tests/stage.mjs --bundle build/drawer-collection.json`
to see the inherited release blocker. At be6a1cd both engines checked
15 script chunks and rejected /manager-app.js at zero-based index 6 of
10 with BRITTLE_ADMISSION_PATTERN_FORBIDDEN. Each passed the other 86
checks. The staging command exited 1.
