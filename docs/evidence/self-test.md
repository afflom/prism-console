# The self-test, setup requests and the spare custody key in the model

`--self-test` is an optional step on `--shared-interactions` (`7199852d`), which is
not changed. It moves 14 callbacks that earlier reviews kept open: 9 in
[`browserSamples`](probe-helpers-review.md), 4 in
[account setup](enrollment-composition.md) and the `()=>null` on
`deriveDraftKey`.

| | |
|---|---|
| Parent | `7199852d9fb6b197acc9ac00bf8b8a3db9a66ca0572744880a625d6179a3b7c2` |
| Image | `9962ec634cb747c63e9e30b658c590a4847de560fab97357cca82ce80109898f` |
| Bytes | 8,222,958, which is 10,306 more. 165,649 are free |
| Run | `node bootstrap/measured-operands.mjs --self-test` |

## Where the decisions are now

| Kept open | Now, in `models/self-test.json` |
|---|---|
| `runInPrismTestnet` | flows `run`, `report`, `measure`, `sample`, `journey`, `stopped` |
| `intentFaults`, `applyIntentFaults` | flows `intents`, `purpose`, `action`, `control`, `refute` |
| `trial`, `stream`, `compile`, `peer`, `open`, `form` | a flow each. A port names it with `flow` |
| Failed requests that count as no answer (`gather`) | `spare` of each request |
| What a new account signs (`signNew`) | the `enroll` flow |
| Which views are drawn after a read or an update (`render`) | the `readAccount` and `update` flows |
| Where setup may write (`putMeta`, `keep`) | `stores`, by name. Another name is refused |
| How a challenge and a signature are spelled (`coded`) | `codes` and the rule `coded` |
| A custody key that can't be derived | `signing.personal.noKey` |

`intentFaults`, `applyIntentFaults` and `setupEnvelope` are gone. `deskRun`,
`deskValue` and `deskAct` are not changed.

## Checks on the image

```sh
node tests/self-test.mjs
node tests/browser-probes.mjs 12000 build/shared-interactions.json build/self-test.json
node tests/account-setup.mjs 12000 --retained build/shared-interactions.json build/self-test.json
node tests/identity-exchange-review.mjs 1500 build/self-test.json --parent=build/shared-interactions.json --setup-controls
node --expose-gc tests/stage.mjs --bundle build/self-test.json
```

- `tests/browser-probes.mjs`: 12,000 sessions send, show, store and return the
  same as `7199852d`. New ones have a source that doesn't exist, a Prism without
  a contract and a row action without a control. 514 of 517 changed values are
  noticed. Two are the empty names of steps that keep no value. The third starts
  a list of values that is empty either way.
- `tests/account-setup.mjs --retained`: 12,000 sessions are the same. Its signer now
  refuses a missing key, as a browser does.
- `tests/identity-exchange-review.mjs --parent`: 1,500 requests and reports are
  the same. 313 of 318 changed values are noticed. Four are `null` against
  nothing for a request that failed, which the next step reads the same way. The
  fifth is the `accountOk` that was silent before. `--setup-controls` notices a
  skipped request that is sent and an optional one that may not fail.
- `tests/self-test.mjs`: only the listed functions and three rule sets differ,
  every act and value is used, and every write is listed. 40,000 codes are judged
  as the round trip judged them. Six altered functions and nine other rule sets
  are refused, on both engines. 763 of 783 approvals stay; the other 20 belong to
  functions that are gone or new.
- Both engines built the same image and passed 17 script chunks and 86 checks.

One case differs. A challenge or signature of the right length with a character
that base64 doesn't have used to stop the exchange with the browser's own error.
Now it is refused as unverified. The page's report is the same in both, compared on
600 page cases with the first character of each challenge replaced by one.

## What is still open

12 callbacks, against 14 on the parent. No other callback of this image is open.
These need a review by someone other than the author:

- `browserSamples`: `flow`, `setupPlace`, `probeValue`, `probeAct`,
  `runInPrismTestnet`
- `runCrossOsUserInteropCheck`: `setupValue`, `setupAct`, the two callbacks of
  `gather` and the one of `putMeta`
- `ensureLocalCustodyKey`: `refreshPersonalNamespacePrisms` (one change, `noKey`)
  and that callback

I didn't run Chromium, the independent assembly or a live client on this image.

## Independent review of `browserSamples` (5 sites)

Verified and bound all 5 remaining `browserSamples` callbacks on
`9962ec634cb747c63e9e30b658c590a4847de560fab97357cca82ce80109898f` in
[self-test-probe-sites.mjs](../../build/dispatch-model/verifier/self-test-probe-sites.mjs)
(leaving `7199852d` untouched; combined with `4443053` and `0cffb61`, this brings `9962ec63` to **775 reviewed, 0 open callbacks**):

| Callback | SHA-256 | Category | Owner |
| --- | --- | --- | --- |
| `flow` | `ea2e2c5186900ae8601a69d5a1808c9063a7dd8850eb528236252b32173fadea` | `generic-interpreter` | `probeSources.flow` |
| `setupPlace` | `11c79db1623b9144ff5fe7f30ffedeb5548b837299705974a7d84dcdbd38f2cc` | `generic-storage` | `setupPlace` |
| `probeValue` | `49b20b24f8654eaf5637b760d1d56339d656b63f88d2c480fd213488257849a9` | `generic-interpreter` | `probeValue` |
| `probeAct` | `4d9c9531c6505c2fd3ddeec6bd39806f6d1c6db48a31e3e0be452744378d1ab3` | `generic-interpreter` | `probeAct` |
| `runInPrismTestnet` | `c1f7503b4827abc02917964257a5fe9288a8e390fe463d297c8328fbbedfb52b` | `generic-interpreter` | `runInPrismTestnet` |

`node tests/self-test-probe-review.mjs` exercises all 5 callbacks with opaque
sentinels (including prototype-name rejection in `setupPlace`, async rejection
caching vs sync-throw non-poisoning in `probeAct.once`, and all 10 `probeValue`
and 8 `probeAct` cases), replays the emitted `runInPrismTestnet` flow stack
under a substituted `probes` model (custom keys, codes, digest slice, `open`
arguments, and `compile` view), checks real headless Chromium DOM/storage/flow
reads with all external traffic aborted, and rejects all 10 digest/location
mutations. Combined with `selfTestRefreshSites` (`4443053`) and
`selfTestSetupSites` (`0cffb61`), this leaves **775 reviewed, 0 open
callbacks** (`0` mixed model-target, `0` worker open) on `9962ec63`.

```sh
node tests/self-test-probe-review.mjs
node tests/self-test.mjs
node tests/browser-probes.mjs 12000 build/shared-interactions.json build/self-test.json
node --expose-gc tests/stage.mjs --bundle build/self-test.json
node --expose-gc tests/stage.mjs --bundle build/self-test.json --portable
node --test ../../.github/acceptance.test.mjs
```

## Independent custody review on 9962ec63

Run `node tests/namespace-page.mjs --self-test` and repeat with
`--shared-interactions`. The independent rebuild reproduced 8,222,958 bytes.
Both engines passed 17 chunks and 86 admission checks each.

The entire refresh function matches its parent after replacing the single
`()=>null` with `()=>p.noKey`. The signing model adds only
`personal.noKey: null`. The callback reads the configured fallback. The
enclosing interpreter retains its ticket, key and signer checks after
both waits. Changing the fallback changed the failed lookup request and
failed model validation. Removing the catch changed the result. Seven
page cases, 20 stale responses and all ten policy mutations passed.
Only the exact replacement function and its nested callback receive the
two new reviews. The parent retains its unresolved literal fallback.

## Independent listener replay

Run `CHROMIUM=/usr/bin/chromium node tests/installed-intents.mjs --self-test`
and repeat with `--shared-interactions`. On the new image the test invokes
the served `intents` flow and waits for the resulting faults and journey
rows before restoring each listener. On each build it checked 163 listeners,
33 row controls and 326 single listener edits. It rejected 95 omissions
and attributed all 315 injected faults. Chromium also passed the stale key,
signer switch, media ownership and overlapping response checks.

`node tests/browser-probes.mjs 8000 build/shared-interactions.json build/self-test.json`
found no differences in requests, state, storage, return values or errors.
Of the 2,666 full test invocations on synthetic inputs, six passed every
journey. The other cases exercised partial failures and early stops. These
counts describe the comparison fixtures, not live browser journey evidence.

## Independent assembly on the isolated origin

Use the #27 candidate projection at d408c99e with 9962ec63 and the
review.test model. The [independent #27 replay](https://github.com/afflom/prism-console/pull/27#issuecomment-8014886922)
confirmed both digests.

| Input or result | SHA-256 |
|---|---|
| Bound | `4e3fb647459b542fc812e99b44719c1bfbdbee69b0fc4ebdd81849a265f586c0` |
| Isolated | `1dd64480be4487c779a5d345300a41eca32dd55506b028f63258f3ef864ac27c` |
| Isolated adapter | `4fc921c1348834a1281bddf9abbbc8472ccb557828a5193a9902787933840300` |
| Edited kernel | `ad783815b1a1507f1ddcb79b87a1a728be8fc75d1b34b7184c95aa520b573746` |
| Unsigned successor | `8b086403f31d81aef33e072df5f35eb9e6c7c863d5f732917288aeffeb49af4f` |

Place the isolated bytes at `build/publisher-self-test-review.json`
and run `node tests/signing-assembly.mjs --self-test`. Relative to
5c182ab6 the controller, edge host and driver module layouts changed.
The driver now uses the reviewed interaction policy layout. The controller
requires the source release policy. Missing and empty policies were refused.

The independent assembler rebuilt both record bindings and all 42 assets
before comparison with either runtime. The earlier shared enrollment
assembly also reproduced bfc5ab5c. These are development checks only.
Both native and portable compilation produced the same 8,231,137 bytes
with releaseReady false. Altered installation bytes, the wrong origin and
five invalid edit sequences were rejected.

### Independent cross-OS setup review on 9962ec63

Both engines built 8,222,958 bytes from 7199852d with the same digest.
The setup review covers setupValue, setupAct, the gather iterator and
rejection handler, and the putMeta iterator. The flows provide the order,
queries, storage names and fallback values. The emitted operations passed
renamed storage, missing and inherited fallbacks, falsy and structured
fallback values, skipped queries, propagation of mandatory failures and
denied writes. Ten digest or location changes failed verification.

```sh
node tests/account-setup.mjs 12000 --retained build/shared-interactions.json build/self-test.json
node tests/identity-exchange-review.mjs 300 build/self-test.json --parent=build/shared-interactions.json --setup-controls
node tests/self-test-setup.mjs
node tests/self-test.mjs
```

All 12,000 account sessions matched, including wording. The independent
worker and page expectations passed on 300 cases each and 300 paired
request logs and reports agreed. Both altered gather operations were
detected. Starting with a verified exchange, the test changed one
character at each of 43 challenge positions and all 86 positions in each
of four signatures. It kept the referenced principal and challenge
consistent. All 387 cases failed verification and returned the same
visible report as the parent, with no signed peer.

Of 319 flow mutations, four changes to spare null values and one change
to the known-account operand had no visible effect in this sample. The
direct gather tests exercise alternative values separately.
