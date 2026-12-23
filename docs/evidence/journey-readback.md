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
- 86 fixture staging checks on each engine. See the [script staging correction](#staging-correction-for-the-readback-model).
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

## Staging correction for the readback model

Do not stage `d020162a`. The signed transaction fixture stopped on the
seventh part of `/manager-app.js` (index 6 of 10). Its JS diagnostic was
`BRITTLE_ADMISSION_PATTERN_FORBIDDEN`. The emitted `readbackRule` calls
the dynamic regular expression constructor on the six model patterns.
The controller parsed successfully and all 86 fixture checks had passed
on each engine. Those checks covered sample statements.

`tests/stage.mjs` now checks the actual script parts as well. It reconstructs
the frames and statements from the served bytes using the independent
release partitioner and invokes `admission.stage` with the image's rule
table on both engines. The check also requires rejection of a synthetic
interior JS part containing a dynamic expression. It uses no keys,
signatures or network. The signed transaction rehearsal remains separate.

| Distribution | Script parts per engine | Result on both engines |
|---|---:|---|
| Contributor build `197b975a` | 14 | Passed |
| Issuer transport `e78f20a3` | 15 | Passed |
| Guarded ordered browser `0f1db844` | 15 | Passed |
| Ordered readbacks `d020162a` | 15 | Refused only the controller part at index 6 |

From `build/dispatch-model`, the first command passes. The second must
exit unsuccessfully on this historical input. Retain the failed build
as a comparison when replacing the pattern rules.

```sh
node --expose-gc tests/stage.mjs --bundle build/latest-order.json
node --expose-gc tests/stage.mjs --bundle build/ordered-readback.json
```

## Readbacks on the ordered browser with guarded navigation

The integration build adds the journey model to the guarded ordered reader.
It uses the existing `installJourneyReadback` transformation and preserves
the standalone controls. It is a comparison input for work on the next
candidate. The operator and signed release checks still need their own
measurements on the selected distribution.

| Output | Measured value |
|---|---|
| Parent | `0f1db844` |
| Distribution SHA-256 | `d020162a93734437037da6b54ad51d3985309a2ca98d3cd55132b029b1254b96` |
| Kernel SHA-256 | `9db8497faa4b868c83a5f837b0f8ab17ad42f72fb2a61cebae72a1364c4851f2` |
| Source | `blake3:d347d1e4f2f9254236e01be5b343f3431059a71b9a66b81bdd0ee8d8c5c09abd` |
| Size before evidence | 8,347,167 bytes, with 41,440 bytes available |

For planning, each evidence placeholder occupies 207 escaped bytes.
The earlier `e78f20a3` witness and transcript occupied 20,943 and 8,592
escaped bytes in the release evidence rehearsal. Replacing the placeholders
with bodies of those lengths would leave 12,319 bytes. The actual size
depends on the evidence generated for this image.

Native and portable builds matched byte for byte across all 42 assets.
The worker stayed unchanged. The routing and readback checks cover
ten routes, 140 refused inventory mutations, thirteen reader callbacks
and 89,079 paired readback sessions. In 886 sessions the new rules
refused earlier as described above. No other differences were observed.
Chromium preserved the latest document in all 15 overlap cases.

The composition check verifies both sets of reviewed helpers, refuses
moving any of 262 browser and 108 worker sites and rejects 38 changes to
fixed release fields. It compares the direct review to a private snapshot
before using the snapshot for repeated callback mutations. The integrated
image has 507 application sites and 531 generic sites across its 1,038
library and mixed callbacks. The common control has a different inventory.

From `build/dispatch-model`, use the existing [ordered browser
builds](browsing-order.md#replay-from-builddispatch-model) and the
parent controls used by the standalone composition review.

```sh
node --max-old-space-size=2600 bootstrap/measured-operands.mjs --ordered-readback
node tests/composed-review.mjs --ordered-readback
node tests/browsing-overlap.mjs --ordered-readback
node tests/journey-routing.mjs --ordered-readback
node tests/readback-primitives.mjs --ordered-readback
node tests/journey-readback.mjs 12000 build/latest-order.json build/ordered-readback.json
```
