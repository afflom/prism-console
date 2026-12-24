# Account keys, signing, the review queue and drafts in the model

`--signing-flows` is an optional step on the combined image of the reader,
editor and account flows. It takes the `ensureLocalCustodyKey` group, which had
40 callbacks open, and moves its decisions into `runtime.signingJourney` of the
source model. The workspace editor's interpreter runs both plans.

| | |
|---|---|
| Parent | `--combined-flows`, `c1194cc961fc2da37f45bb2ce19875d2b5b0bb2572e096b202ebd74bf2d1a613` |
| Image | `6376f76ae2c92eb386ec5cdeaa8e44144a3219d910013eb154fb02350f9e8761` |
| Bytes | 8,057,373, which is 31,422 more. 331,234 are free |
| Run | `node bootstrap/measured-operands.mjs --signing-flows` |

## Where the decisions are now

| Before, in code | Now, in `models/signing-flows.json` |
|---|---|
| Key algorithm, key uses, when a new key is made and when the old one is used | `custody` and the `ensureKey` flow |
| Which approvals count, what blocks a proposal, what is ready | `values.ruling` and the named rules in `finds` |
| Queue filter, order, search and which row a button means | `values.visible`, `values.reviewed` |
| Order of review, approval, countersigning, promotion and publishing | `promoting`, `approving`, `countersigning`, `publishing` |
| Rebase of a draft, and the staged release with its parts and records | `rebase`, `submitting`, `stageRelease`, `stagePart`, `stageFile` |
| What a failed step shows and restores | `failed`, `caught` and `after` on the row |
| Which shared fields a flow may write | `writes`, four fields |

`countersignParts`, `changedTargets`, `reviewRebase`, `stageAsset` and
`stageRelease` are gone. Eleven functions became one line that names a flow.
`newCustodyKey` makes the key with the settings of the flow, and the private key
still can't be exported. The storage calls keep their own functions, which did
not change. I left `refreshPersonalNamespacePrisms` and the pin, lock and drawer
code alone.

## Checks

- `tests/signing-journey.mjs --flows` compares the console with its parent in
  8,820 cases. In 8,797 both send, sign, store, show and refuse exactly the same.
  In 18 both refuse a record that can't be read, and the engine names another
  field. The test names the other five:
  - Two searches with a broken filter and two releases without a list of outputs
    are refused by both, for another reason.
  - If the reply that stores the kernel head has no record ID, the old code went
    on. This one stops with `Failed staging chunk kernel-head.json`.
- 1,666 of 1,670 changes of one rule or value give another result in some case.
  The other four repeat a check that another step also makes. They are listed in
  `signing-flows-native.json`.
- The compiler refused five other rule sets and 11 bad edits. The portable engine
  passed the 14 valid journeys, 11 bad edits and two other rule sets.
- `tests/workspace-editor.mjs --signing-flows` runs the editor on the changed
  interpreter. All 8,000 random and 68 ordered sessions match, and no rule change
  went unnoticed.
- `tests/signing-flows.mjs`: only the listed functions differ. Every flow names
  known acts and operators, none is unused, and every write is listed. The review
  refuses each of the 16 functions when altered.
- Both engines rebuilt the same image. The portable stage check passed 16 script
  parts and 86 admission checks.

## What is still open

| Callbacks open | Parent | This image |
|---|---:|---:|
| `ensureLocalCustodyKey` | 40 | 16 |
| `rebuildWorkspace`, with the shared interpreter | 48 | 68 |
| All | 315 | 311 |

The count falls by only four, because the shared interpreter got more operators
and acts. 18 earlier reviews of functions that are gone or rewritten don't carry
over. Of the 16, four are in `refreshPersonalNamespacePrisms`.

For a review, `deskRun`, `deskValue` and `deskAct` hold nearly all new code.
`deskAct` calls the existing signing, storage and request functions by name.
The editor has a flow named `handoff` and signing has an act with that name. A
plan looks for its own flow first, and `tests/signing-flows.mjs` checks that this
is the only shared name.

Someone other than the author has to review these. I didn't run Chromium, a real
browser key store, the independent assembly or a live client on this image.

## Independent signing review on 6376f76a

The combined reader and signing changes share a source branch. This review
covers the signing image in the table above. It confers no approval on a
different distribution. Run from `build/dispatch-model` after building
`combined-flows` and `signing-flows`.

```sh
node tests/signing-browser-review.mjs
node tests/signing-flows.mjs
node tests/signing-journey.mjs --flows --source
```

The browser test serves the emitted page and controller from memory on a
reserved origin. It adds a test reference to the existing functions. Chromium
creates a non-exportable private key in a fresh profile. A new page restores
the same single key from IndexedDB and verifies a local test message. External
traffic is blocked. The test checks for requests to the mirror host and scans
the manifest and served text for repository references. No human key,
publisher signature, deployment or hosted account is involved.

The independent review identifies exactly 36 sites in `verifier/signing-sites.mjs`.

* Eleven signing entry points delegate to named flows or evaluate the model’s
  queue expressions. The twelfth site uses browser key generation with the
  algorithm and uses supplied by the custody model.
* Four editor sites interpret the flow and constrain writes. Sixteen nested
  value callbacks project fields, apply filters or read display state. Four
  action callbacks render progress or views and invoke the named action
  through the existing request adapter.

The verifier checks the enclosing function and occurrence count, including
two identical argument projections. The test moves and changes each reviewed
site independently. It also checks the full inherited review set after
removing rewritten bodies. The review leaves personal namespace refresh,
proposal sorting and overlap, the action dispatcher, handoff and approval
callbacks open. The interpreter and signing entry points are shared with
other operations, so retain the editor regression when integrating a child.

On this image the inventory keeps 539 earlier reviews. It rejects 72
independent site changes and 16 altered functions. The parent had 315
unresolved application callbacks. The signing variant had 311 before this
review and 275 afterwards, counting both library and mixed callbacks.
The live publisher has no numeric callback quota. This result alone cannot
enable either runtime capability.

## Combine signing with the media reader

Build from the [media reader](stage-ports.md#give-media-previews-their-own-navigation-ticket)
at b689766b. Keep the separate signing build at 6376f76a for comparison.
This is an unbound integration check, separate from the earlier enrollment
measurement on ae4a084b. No evidence bodies or signatures transfer.

```sh
node bootstrap/measured-operands.mjs --reader-signing
node --expose-gc tests/stage.mjs --bundle build/reader-signing.json
node tests/installed-intents.mjs --reader-signing
node tests/signing-browser-review.mjs --reader-signing
node tests/signing-flows.mjs --reader-signing
```

Both engines produced 8,066,821 bytes with SHA-256
`d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0`.
There are 321,786 bytes left under the cap. Both engines passed 16 script
chunks and 86 staging checks. The source comparison permits only the
new signing model, its compiler guard and the library reference to
differ from reader-media. The test separately compares the emitted
controller statements and worker.

Chromium exercised 163 listeners and 33 row controls, rejected 95
omissions and attributed 315 faults. The media and late-reply checks
passed. In an isolated browser context a second page recovered the
same non-exportable key from IndexedDB and verified a test message.
No mirror requests were observed.

The joint inventory has 832 modeled functions, zero inherited functions
and 258 open callbacks. The browser group retains 19 launch and eight
event sites. Four personal namespace refresh sites and 44 workspace
editor sites remain. The independent findings apply only to matching
functions and owners. Neither the callback totals nor these isolated
tests establish publisher acceptance.

The signing review retained 557 previous approvals and applied the 36
independent findings. It rejected all 72 location or digest changes and
16 altered functions. To compare signing journeys directly against the
media parent, run `node tests/signing-journey.mjs --reader-signing`
and repeat with `--portable`.
