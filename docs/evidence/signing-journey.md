# Signing, review queue and publishing from the source model

The browser functions from `waitForCausalWrite` to `refreshScmDrafts` load the review
queue, prepare a draft, sign it, submit it, record decisions and publish. Their choices
were conditions, requests and messages in the code. They are now one record,
[`runtime.signingJourney`](../../build/dispatch-model/models/signing-journey.json).

This is part of the open `ensureLocalCustodyKey` group in #8. That function itself is
left byte for byte as it was, for the key custody work. The group stays counted until
that work is in and someone else reviews the remaining functions.

| Image | SHA-256 | Bytes |
|---|---|---|
| Before, from [release-selection](release-selection.md) | `63d0e43f…` | 8,348,415 |
| After | `61575674…` | 8,351,093 |
| Before, from [clock-effects](clock-effects.md) | `dd2c1fdb…` | 8,341,644 |
| After, on that image | `d6930412…` | 8,350,831 |

On the second pair this step costs 9,187 bytes and leaves 37,776 below the limit. The
[callback step](runtime-admission.md) for `executeMachine` also applies on top. That
gives `eafca4c1…`, 8,352,118 bytes, with 81 linked transitions on both engines.

## What the model holds

| Field | Decides |
|---|---|
| `attempts`, `retry` | Tries for a write, waits between them, which refusals may be tried again |
| `requests` | Every operation sent to Prism, with its arguments and returned fields |
| `steps` | What must be true before each step, and the reason shown when it is not |
| `queue` | Which proposals each list shows, their order and their labels |
| `terms`, `access` | Statement and decision names, and who may act |
| `staging`, `keep`, `owner` | Upload parts, what a refresh keeps, which signer owns a draft |
| `controls`, `views`, `messages`, `errors` | Buttons, cards and words |

The [remaining functions](../../build/dispatch-model/src/signing-journey.js) call Prism,
hold the page state and apply those fields.

## Same behavior as before

The [test](../../build/dispatch-model/tests/signing-journey.mjs) runs the published
functions from both images on the same generated records. Both must make the same
requests in the same order, sign the same bytes, show the same page and end in the same
state, or refuse.

- The [native run](signing-journey-native.json) compared 8,467 cases. Both images accepted
  5,586 and refused 2,881. 27 of those refusals use other words.
- Changing any one of 471 rules or values changes a result. Five more change nothing
  because another check repeats them. The report names the five.
- The [portable run](signing-journey-portable.json) compiles the same image and repeats
  the valid journeys.
- The native comparison was repeated on the [second pair](signing-journey-combined-native.json),
  and the [portable one](signing-journey-combined-portable.json) as well.

`signAndSubmitDraft` derived a draft key that it never used. That call is gone. It sent
no request.

## A policy change through Prism

`setWriteAttempts` takes 1 to 6 and is in the source editor and in `rebuild_workspace`.
Set to 3, both engines return the same child, which stops after three tries. The
installed image makes five, with waits of 400, 800, 1,600 and 3,200 milliseconds. Eleven edits
outside the bounds or with extra fields were refused.

No other rule has an edit operation, and the compiler refuses them. Five changed models,
for example one that needs no approval, returned `BAD_CONTROLLER_PROJECTION`.

## Hidden rules are refused

The [inventory test](../../build/dispatch-model/tests/signing-journey-inventory.mjs) made
14 attempts to put a rule somewhere else: in a function, only in the served file, or in
rules that do not come from the model. The verifier refused [all 14](signing-journey-inventory.json).

Open groups stay at 22. This group goes from 70 to 90 callbacks, while its code goes from
50,969 to 24,390 bytes. Each remaining function is pinned in the
[verifier](../../build/dispatch-model/verifier/signing-journey.mjs), but none has an
independent review yet.

## Staging and the release journey

- Both engines passed all 86 staging checks on the complete [measured image](measured-profile.md)
  `1b420669`, which adds the `executeMachine`, profile and ownership steps.
- #30's journey passed with both engines on a private copy of `1b420669` (`a0098e93…`).
  It signs, stages, compares and promotes a full release with these functions, on a local
  ledger, and it refused the 7 submissions it must refuse.
- Not run: Chromium.

## A fault in the first version

The first version of this step, in `59bc5508` and every image built from it up to
`85172702`, could be refused when the console is staged. Admission reads the console in
parts of about 38,000 characters. A part that names `submitReleaseSignature` and
`preparePromotionStatement` must also name the confirmation between them. The request
table named both, with `waitForCausalWrite` about 16,000 characters later. When the profile
step moved a part boundary between them, #30's journey stopped with
`UNCONFIRMED_WRITE_RACE_FORBIDDEN` on both engines. The 86 staging checks do not stage a
rebuilt console, so they passed.

Each request that waits for confirmation now says so in the model, as `causalConfirm`, and
the code waits only where the model says it. The word stands between the two requests, so
no cut can separate them. The test checks that for every pair, and it fails without the
word. The admission rule is unchanged.

## Reproduce

From `build/dispatch-model`, after the steps in [release-selection](release-selection.md):

```sh
node --max-old-space-size=2600 bootstrap/signing-journey.mjs
node --max-old-space-size=2300 tests/signing-journey.mjs
node --max-old-space-size=2300 tests/signing-journey.mjs --portable
node --max-old-space-size=2300 tests/signing-journey-inventory.mjs
```

For the second pair, first build `build/clock-effects.json` as described in
[clock-effects](clock-effects.md). This step goes in after the stream clock. It stops on
the plain edge calls image, whose edit plan has another shape.

```sh
node --max-old-space-size=2600 bootstrap/signing-journey.mjs --bundle build/clock-effects.json --out build/signing-journey-combined.json
node --max-old-space-size=2300 tests/signing-journey.mjs --combined
node --max-old-space-size=2300 tests/signing-journey.mjs --combined --portable
```

## Independent review of shared signing adapters

This review covers ten shared functions and their ten nested callbacks on
`263051a0`, `d119b883` and `5f55d2ca`. On all three, the source model
matches the emitted declaration and the same 20 function bodies occupy
the same enclosing functions. The inventory now counts 70 remaining
callbacks in the signing and custody group out of 90.

| Adapter | Evidence per image |
|---|---|
| `journeyIs`, `journeyStep` | 38 valid inputs, then 80 individual condition failures with the declared error |
| `journeyText`, `journeyView`, `journeyStatus` | All seven control bindings, row references, nested elements, conditional text, JSON, fallback and status output |
| `journeyAsk`, `journeyWrite`, `draftOptions` | 20 requests parsed with GraphQL, argument types and authenticated transport options, confirmation retries vs. one-shot requests |
| `signedEnvelope` | The supplied frame goes to the signer once and the returned envelope contains only the four intended fields |
| `waitForCausalWrite` | 96 schedules across six attempt limits, the five-failure stop, server delay cap, credit recovery and permanent refusal |

The review runs the emitted functions with recorded calls, a simulated
clock, DOM and signer, and structural equality for the record comparison.
It does not exercise live signing. The composed review rejects relocating
any of the 20 sites or changing any of their digests. Changing the parent
HTML withdraws the review on the combined editor. No workflow, choice of
signer, custody operation, quorum decision or publication is approved here.

Run these commands from `build/dispatch-model` with the three images and
the comparison parents from [browser checks](browser-checks.md).

```sh
for file in transaction-editor issuer-registration issuer-browser-checks
do
  node tests/signing-adapter-review.mjs "build/$file.json"
done
node tests/editor-review.mjs --transaction-editor
node tests/composed-review.mjs
node tests/composed-review.mjs --issuer-registration
node tests/composed-review.mjs --issuer-browser-checks
```

## Proposal queue review

The queue test compares 22 emitted functions, the signing model and the
queue display inputs across three builds. It runs their shared code in
Chromium with disposable records. A stub supplies the query response and
a test listener forwards the browser event to the emitted row handler.
A recorder replaces the signing call. No network requests, signatures or
release writes occurred.

Of 27 records, the three pages showed 12, 12 and 3. After the queue shrank
to five records, the offset returned to the first page. The test changes
the page size, labels, order and filter in memory. It also verifies that
an older response arriving last cannot overwrite the new list.

One unchanged selection reached the recorder. Nine attempts stopped
before it. The cases cover a signer change, a locked session, a removed
row, changed operations, a different parent, movement off the current
page, a changed filter, a failed query and a synthetic click. The checks
of distinct approvers, quorum values and blockers cover display behavior
only. Actual approval, custody and promotion require separate evidence.

The independent inventory counts only the page slicer and the numeric
three-part version comparator, including two nested conversions. Those
four display callbacks bring the reviewed signing helpers from 20 to 24
on each pinned build. Proposal eligibility, row selection, queue routing
and signing remain application responsibilities.

Run from build/dispatch-model with the [three images](browser-probes.md)
and their comparison parents. The last command checks the earlier build
keeps its original 20 sites.

```sh
node tests/queue-controls-review.mjs
node tests/composed-review.mjs --combined-live
node tests/composed-review.mjs --combined-response
node tests/composed-review.mjs --browser-probes
node tests/composed-review.mjs --browsing-paths
```
