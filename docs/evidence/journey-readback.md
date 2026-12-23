# Journey readback rules

`--journey-readback` on `--issuer-transport` moves the rules of the journey
readbacks into `runtime.journeyReadback`: the requests and their options, the
conditions, the notes of each step, the names of the stored marks and the texts.
They cover the account, namespace, app stage and SCM handoff readbacks, the
workspace continuity probe, the review check and the counts of a report.
`models/journey-readback.json` has 92 named groups of conditions, and 590
conditions and values in total.

| Variant | SHA-256 | Bytes left |
|---|---|---:|
| `--journey-readback` | `467eb63f6efb15108fbc29ee56cec61a63b753072c8f6be0e7482df4755e218a` | 49,166 |

Native and portable rebuild it byte for byte. The worker is the parent's.

## What is still code

- `readbackRule` has the tests that the conditions name. `readbackStep`,
  `readbackPick`, `readbackText` and `readbackReport` apply them.
- The order of the requests, and which action leaves a mark, stay in the
  `observe…` functions, `finishGraphHandoff` and `recordAccountAction`.
- `releaseReview` and `proposalReview` are the parent's bytes. They already read
  their policy from the release model.

## Differences from the parent

The step is not an exact copy. Each of these refuses at least what the parent
refused. The comparison counts them apart, as `earlier`.

- An account receipt with a negative ledger position leaves no mark.
- An empty row in the lists of approvals, promoted proposals or installed apps
  refuses the readback, wherever it is.
- A flow name that is not text is refused before the first request.
- An app without a valid version is refused with the changed parent message.
- Where the parent stopped on a missing value with an engine error, the message
  is now the one of the condition. `stageAction` leaves no mark there and
  returns.

## Checks on `467eb63f…`

- `tests/journey-readback.mjs 12000` compares 89,079 sessions with `e78f20a3…`
  in requests, stored marks, notes, texts and results: 12,000 random sessions,
  and every value of up to 12 complete runs of each story, damaged in nine ways.
  88,193 are equal and 886 differ only as listed above.
- `--rules` changes each of the 590 conditions and values in turn. 570 changes
  show in a session. The other 20 are named in the test with the reason: another
  condition refuses the same replies. Any other silent change fails the test.
- 29 altered functions and two altered rules are refused by the release review,
  and two altered rule sets by the compiler on both engines.
- 86 staging checks on each engine.
- `tests/composed-review.mjs --journey-readback`: all other declarations and the
  worker are those of the parent. 238 browser and 108 worker sites carry over and
  no moved site passes. The digest helper in `checkPersonalStatement` loses its
  approval, because the function around it changed.
- The queue, display and measurement reviews in Chromium run the same emitted
  code on this image.

## Independent review of the emitted helpers

On 467eb63f the verifier at a790e87 found 480 open callbacks. The
independent review below covers 13 of them. The resulting counts are
467 open and 520 generic. The e78f20a3 assembly input remains at 470
open and 508 generic. These images have different callback inventories.

| Emitted functions | Reviewed behavior | Sites |
|---|---|---:|
| readbackRule, readbackRow, readbackStep | Interpret a named test, bind a row, propagate failure | 5 |
| readbackPick, readbackText | Project specified paths and literals, delegate text formatting | 3 |
| readbackSlot | Read and parse a caller-selected session value | 1 |
| readbackAsk, readbackInit, readbackSend, readbackCall | Select a query field, copy request options, serialize POST and JSON-RPC inputs | 4 |

The focused test runs the emitted functions with substituted storage,
transport and policy calls. It checks both outcomes of comparisons,
including inherited keys, exact multiplicity, missing fields, false and
zero values, malformed stored data and changed request parameters.
The composed review binds the functions and three inner callbacks to
their exact owners on this digest only. It checks 251 browser sites and
108 worker sites and refuses every relocation.

Identity selection in readbackIs, plan validation and evidence in
readbackReport, dispatch fallback, application readers and decisions
inside the delegated policies remain outside this approval. There is no
live Testnet or publisher result here.

## Reproduce from build/dispatch-model

```sh
node --max-old-space-size=2600 bootstrap/measured-operands.mjs --journey-readback
for part in 0 1; do node tests/journey-readback.mjs 12000 $part/2 & done; wait
for part in 0 1; do node tests/journey-readback.mjs --rules $part/2 & done; wait
node tests/setup-refusals.mjs --journey-readback
node tests/setup-refusals.mjs --journey-readback --compiler
node tests/readback-primitives.mjs
node tests/journey-routing.mjs
node tests/composed-review.mjs --journey-readback
node tests/browsing-views.mjs
node tests/queue-controls-review.mjs
node tests/probe-sources-review.mjs --journey-readback
node --expose-gc --max-old-space-size=2300 tests/stage.mjs --bundle build/journey-readback.json
```

## Independent journey routing check

Run `node tests/journey-routing.mjs` after building the image above. The
test compares the entire 37-entry inventory to the e78f20a3 parent, reads
the model digest from the served HTML and invokes the emitted Testnet
entry and router. Spies at the six reader boundaries recorded all ten
execution routes in order, with the reviewed journey, revision, version
and review argument. The test does not credit any reader result.

Across those ten entries, removing or changing a postcondition, removing
execution, using an inherited property name or another valid route,
dropping a step and changing the ID each failed with both the original
model digest and a recomputed one. All 140 failures preceded sampling.
The integrity check belongs to the Testnet entry. The router alone
defaults to continuity when it finds no named reader, so this test gives
no independent approval to arbitrary direct calls or the flow policy.
