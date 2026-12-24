# Reader routes and owner pins

Start with [session-pins](display-session.md#keeping-pins-across-sessions)
at 38536143. The new child includes [stream routing](stream-route.md).
It occupies 8,002,771 bytes with SHA-256
`0efd278a219739c627e9e4095631d499219d7fbd642db495c652868cea64e11d`.
This is a separate test of the browser and leaves the 72effce9 measurement
unchanged.

The [reader rules](../../build/dispatch-model/models/reader-flow.json)
select which tab launches an app and which render source or links.
The model orders the item and specification cards, supplies the address
bar arguments, selects the local fallback and checks the active request
before each visible navigation effect. The app receipt and event handlers
remain unchanged. The [inventory](reader-inventory.json) compares sites
by enclosing function, exact bytes and category. It preserves the 12
existing display reviews in the reader group and leaves all 44 other sites
open for independent review. The full browser has 549 reviews and 339
open model-target callbacks.

Only an exact namespace owner may now import the corresponding legacy
pins. A delegated subject signing in first cannot acquire them. A damaged
account list starts empty and never falls back to a legacy list. A visible
pin can be saved again after a JSON parse failure or a non-array result.
No change is made to the old shared list. The Chromium fixture tests
malformed JSON, an object and null in each storage location, followed by
an actual pin, lock and unlock. These are isolated tests with synthetic
subjects, not live provider observations.

## Reproduction

Run from build/dispatch-model. The navigation, display and stage suites
also read their historical comparison images.

```sh
node bootstrap/measured-operands.mjs --reader-flow
node --expose-gc tests/stage.mjs --bundle build/reader-flow.json
node tests/reader-flow.mjs --compiler
node tests/browsing.mjs 8000 build/session-pins.json build/reader-flow.json
node tests/stage-commit.mjs --reader-flow
node tests/browsing-overlap.mjs --reader-flow
node tests/reader-display.mjs --reader-flow
node tests/installed-intents.mjs --reader-flow
node tests/stream-schedules.mjs --reader-flow
node tests/reader-inventory.mjs | cmp - ../../docs/evidence/reader-inventory.json
```

The 8,000 paired sessions agreed. None of the 15 overlapping navigation
cases accepted a stale result. Two additional local fetch schedules
delivered late success and failure after a supplied document had won.
The stream suite exercised 1,536 schedules with retries. Both engines
passed 15 script chunks and 86 admission controls.
