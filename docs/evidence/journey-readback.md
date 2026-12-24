# Journey readback rules

`--journey-readback` on `--issuer-transport` moves the rules of the journey
readbacks into `runtime.journeyReadback`: the requests and their options, the
conditions, the notes of each step, the names of the stored marks and the texts.
They cover the account, namespace, app stage and SCM handoff readbacks, the
workspace continuity probe, the review check and the counts of a report.
`models/journey-readback.json` has 92 named groups of conditions, and 601
conditions and values in total.

| Variant | SHA-256 | Bytes left |
|---|---|---:|
| `--journey-readback` | `15a11c4a67960ac1aac53370b2c70d5e242188c40bab9ddb74c69fc7d39edde0` | 48,238 |
| `--ordered-readback` | `c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67` | 40,512 |

Native and portable rebuild both byte for byte. The worker is the parent's.
These replace `467eb63f…` and `d020162a…`, which staging refuses. The
[correction](#staging-correction-for-the-readback-model) has the details.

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

## Checks on `15a11c4a…`

- `tests/journey-readback.mjs 12000` compares 89,079 sessions with `e78f20a3…`
  in requests, stored marks, notes, texts and results: 12,000 random sessions,
  and every value of up to 12 complete runs of each story, damaged in nine ways.
  88,193 are equal and 886 differ only as listed above.
- `--rules` changes each of the 601 conditions and values in turn. 581 changes
  show in a session or in the comparison of the shapes. The other 20 are named in the test with the reason: another
  condition refuses the same replies. Any other silent change fails the test.
- 30 altered functions and two altered rules are refused by the release review,
  and two altered rule sets by the compiler on both engines.
- 86 fixture staging checks on each engine, and all 15 script parts pass
  staging on both.
- `tests/composed-review.mjs --journey-readback`: all other declarations and the
  worker are those of the parent. No moved site passes. The digest helper in `checkPersonalStatement` loses its
  approval, because the function around it changed.
- The queue, display and measurement reviews in Chromium run the same emitted
  code on this image.

## Independent review of the emitted helpers

The original review covered `467eb63f`. The [independent comparison](shared-browser.md)
checks the new `readbackShape` and the revised `readbackRule`. Each is a
generic interpreter with one inner callback. Neither contains an identifier
alphabet, a protocol prefix or an application length limit. The model
supplies these values. The verifier binds the two helpers and their
callbacks to their exact owners and bodies, bringing the reviewed reader
total to 15 sites.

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
| Readbacks `467eb63f` | 15 | Refused only the controller part at index 6 |
| Corrected readbacks `15a11c4a` | 15 | Passed |
| Corrected ordered readbacks `c02bcefe` | 15 | Passed |

The six patterns are now six `shapes` in the model. A shape has a `prefix`, the
allowed `first` character, the allowed `chars`, and the `least` and `most`
length after the prefix. `readbackShape` applies them. The bootstrap step
refuses a readback source that names the pattern constructor.

`tests/journey-readback.mjs --rules` compares the emitted check with the six
former patterns on 7,706 values: every length up to 90, every character up to
U+00FF at the start, middle and end, eight wrong characters at every position,
line ends and text after the last character, other prefixes, and values that are
not text. They agree on all of them. The test also changes each field of each
shape and sees every change.

`467eb63f` and `d020162a` stay as negative controls. This branch no longer builds
them. Commit `7d36747` does, with the same two options. Keep those files under separate names.
The corrected [drawer](drawer-collection.md) and [shared browser](shared-browser.md)
both use `c02bcefe` as their input.

```sh
node --expose-gc tests/stage.mjs --bundle build/latest-order.json
node --expose-gc tests/stage.mjs --bundle build/journey-readback.json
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
| Distribution SHA-256 | `c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67` |
| Kernel SHA-256 | `7b754fb36f6c5a25aae1eca99584a16c52bc687d849c5f6888e514271105b91e` |
| Source | `blake3:fa695cecf31ea23e41473b3ff569d3d7e26d846161d674d0f24727ca24296b9b` |
| Size before evidence | 8,348,095 bytes, with 40,512 bytes available |

For planning, each evidence placeholder occupies 207 escaped bytes.
The earlier `e78f20a3` witness and transcript occupied 20,943 and 8,592
escaped bytes in the release evidence rehearsal. Replacing the placeholders
with bodies of those lengths would leave 11,391 bytes. The actual size
depends on the evidence generated for this image.

Native and portable builds matched byte for byte across all 42 assets.
The worker stayed unchanged. The routing and readback checks cover
ten routes, 140 refused inventory mutations, the reader callbacks
and 89,079 paired readback sessions. In 886 sessions the new rules
refused earlier as described above. No other differences were observed.
Chromium preserved the latest document in all 15 overlap cases.

The composition check verifies both sets of reviewed helpers, refuses
moving any of 268 browser and 125 worker sites and rejects 38 changes to
fixed release fields. It compares the direct review to a private snapshot
before using the snapshot for repeated callback mutations. The integrated
image has 486 application sites and 554 generic sites across its 1,040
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

## Nested callback review on the shared browser

At 316b3f2 the recordAccountAction group still had 79 open callbacks
after the earlier reader review. The [nested adapter tests](../../build/dispatch-model/tests/readback-composition.mjs)
execute 20 of these in isolation from the emitted module. They bind the
body, name, parent function and location of each closure. Moving any of the
20 outside its parent or changing its digest must fail. The test also checks
that each enclosing function remains open.

| Enclosing function | Generic callbacks | What the comparison exercises |
|---|---:|---|
| readbackIs | 1 | Positive and negated calls to the supplied evaluator |
| readbackReport and observeReview | 3 | Two projections into step logs and one named response header lookup |
| checkPersonalStatement | 1 | UTF-8 hashing of model-selected text |
| requireCurrentReview | 1 | Lookup by a supplied field name |
| observeContinuity | 3 | JSON after the response check, numbered RPC envelopes and timer forwarding |
| summarizeJourneys | 5 | Extracting IDs, set membership, presence and duplicate counts |
| releaseReview | 6 | Assertion, element comparison, two nonempty field checks and two supplied comparisons |

The 59 remaining sites include the selection and order of account,
personal and handoff observations, route selection, continuity and
approval steps, release authorization, identity checks and the criteria
for counting a journey as passed. The test uses arbitrary facts, Unicode,
synthetic response errors and different field names. No request is sent.
The host-site verifier applies this review only on the four images with
the corrected readback interpreter.

```sh
node tests/readback-composition.mjs
node tests/composed-review.mjs --ordered-readback
node tests/composed-review.mjs --journey-readback
node tests/drawer-collection-review.mjs
node tests/drawer-collection-review.mjs --shared-browser
```
