# Release review rules move to the source model (#8, release handoff group)

**Development evidence only. Runtime admission stays blocked.** This covers the
`requireMatch` group of #8, "release handoff and staging". An AI agent (Claude)
acting for Kevin prepared it. No hosted Prism, publisher or browser was used.

| | Before | After |
|---|---|---|
| Image | `66341217…` (`draft-signing.json`) | `8b7d41de…` (`handoff-review.json`) |
| Distribution | 8,353,263 bytes | 8,350,711 bytes, 2,552 fewer |
| Open groups | 22 | 22 |
| Callbacks in this group | 45, 18,762 bytes | 53, 17,234 bytes |
| Where a check, limit, tool name or message lives | Inside the callbacks | `runtime.handoffReview` in the workspace source |

The group stays counted as open. Its helpers are pinned by digest and still need a
review by someone who did not write them.

## What moved

[`models/handoff-review.json`](../../build/dispatch-model/models/handoff-review.json)
holds 42 named steps with their refusal messages, the size limits, the tool and
operation names, and the review summary. The compiler places the model in the
controller where the library has the marker `@prism:handoffReview@`.

The [remaining code](../../build/dispatch-model/src/handoff-review.js) measures
bytes, calls Prism, and asks for a step by name. One helper, `handoffRule`, reads a
rule. It knows eight tests: `model`, `present`, `is`, `same`, `covers`, `within`,
`receipt`, and a refusal for anything else. `model` calls a relation that was
already compiled from the source, such as `releaseChecks.header`. The standards
comparison and the part splitter already read projected models, so they are
byte for byte the same.

The compiler used to write `workspaceGuards`, `releaseChecks` and
`checkPrivateRelations` as one JavaScript expression per field. It now writes the
source rows and one short reader for each table. The rows and the callers did not
change. This saved 13,647 bytes and paid for the new model.

[`installHandoffReview(source,lib,host)`](../../build/dispatch-model/bootstrap/handoff-review.mjs)
edits a decoded source and library in place, so it can join the shared #8 build
before #45. It names no release size, delegation suffix or ledger.

## Reproduce

Build `draft-signing.json` as in [runtime-admission.md](runtime-admission.md). Then, in
`build/dispatch-model`:

```sh
node --expose-gc --max-old-space-size=2400 bootstrap/handoff-review.mjs
node --max-old-space-size=2500 tests/handoff-review.mjs --update
node --max-old-space-size=2500 tests/handoff-review.mjs --portable --update
cmp build/handoff-review-native.json build/handoff-review-portable.json
node --max-old-space-size=2500 tests/handoff-review-inventory.mjs --update
node --expose-gc tests/stage.mjs --bundle build/handoff-review.json
```

The native comparison takes about 15 minutes.

## The same decisions

The test takes the review code out of both published consoles and gives both the
same records. It changes one value at a time in the plan, the draft, each ledger
reply, the Testnet reply, the rebuilt receipt and the signing statement. Both must
return the same value, send the same requests, keep the same recovery journal and
show the same progress.

The [native run](handoff-review-native.json) compared 69,339 records. Both accepted
65,909 and refused 3,430. Most accepted changes are in fields that the review never
reads. In 13 refusals the wording differs, because one side met a missing object
before it reached a check. The [portable run](handoff-review-portable.json) repeats
the policy edit, the valid journeys and the stated cases, since the review code is
the same JavaScript on both engines.

The test then removes one rule at a time from the model. For 76 rules, a record that
was refused gets further without it. The other 14 repeat a stricter check, for
example a size next to a digest, and the report lists them. `complete` cannot fail,
because the loop above it gives every part a receipt or stops. The old code had both
kinds too.

Every generated file is cut to three small parts so that this is quick. #30 runs the
full-size files, below.

## A policy change through Prism

`setReviewPartLimit` changes the largest part that a review accepts, from 1,024 to
38,500 bytes. It is in the source editor and in `rebuild_workspace`.

- Set to 30,000, both engines returned the same child, `adbd2e0b…`. Its console reads
  a 30,000-byte part and refuses 30,001. The installed one reads 38,500 and refuses
  38,501, as before.
- 12 edits were refused: outside the bounds, not a whole number, or with an extra
  field.
- The other rules have no edit operation. A change to one fails the inventory until
  its digest is reviewed again.

## Hidden rules are refused

The [inventory](handoff-review-inventory.json) refused all 14 of these: a changed
helper in the library or only in the served page, a rule or message added in code,
the rules pasted in place of the marker, a second marker, a marker without a model,
a removed rule, a limit above the bound, served rules that differ from the model,
rules projected from another field, a controller that does not project them, and a
changed row or reader of a relation table.

## The rest of the release

- `tests/stage.mjs` passed 86 native and 86 portable checks.
- Each engine rebuilt the image to the same bytes.
- #30's journey ran on this image on both engines: 26 private writes, 394 staged
  records compared, 9 altered private reviews and 7 submissions refused. It is in
  the #30 branch as `tests/release-handoff.mjs --handoff-review`.

## Room for the release evidence

The staging change from #45 and the three compaction passes were applied to this
image and, as a control, to `66341217`. Only the pinned inputs and the entry numbers
below changed.

| Starting image | After #45 | After compaction | Left for both evidence documents |
|---|---|---|---|
| `66341217` | 8,382,743 bytes | 8,342,131 bytes | 46,890 bytes |
| `8b7d41de` | 8,380,195 bytes | 8,339,999 bytes | 49,022 bytes |

The compacted image `f48abd4c…` passed 86 native and 86 portable staging checks. It
is a size trial, not a candidate.

The marker moves the later entries of `drivers.controller`. `compact-browser.mjs`
selects entries by position, so with this change it needs `[2,4,6,8]` in place of
`[2,4,6]`. Renaming locals changes the helper digests, so the inventory has to run
before that pass or on its reversed text, as for the other reviewed helpers.

## Not covered

- Independent review of the 53 helper bodies.
- Chromium. The review buttons and the new editor option were not clicked.
- The combined image with #48 and the other #8 changes.
