# Edge release selection from the source model

The edge translator decides which release to run. It reads the public ledger, checks
who signed the newest head, falls back to older records, then to the site's own
manifest. Those choices were constants and conditions in the translator. They are now
one record, [`runtime.releaseSelection`](../../build/dispatch-model/models/release-selection.json).
This covers two open groups in #8, `DELEGATION_LEDGER_SUFFIX` and `rekorPostJson`.
Both stay counted until someone else reviews the remaining functions.

| Image | SHA-256 | Bytes |
|---|---|---|
| Before, from [handoff-review](handoff-review.md) | `8b7d41de…` | 8,350,711 |
| After | `63d0e43f…` | 8,348,415 |

## What the model holds

| Field | Decides |
|---|---|
| `ledger` | Ledger address and paths, tries, timeout, which failures to retry, batch size, records read per part |
| `tags` | Ledger names for releases, heads, packages and delegations |
| `records` | The statement type each record must have |
| `certificates` | Which certificate role or issuer makes a key trusted when DNS lists none |
| `delegation` | Which statements grant or end a delegation, and the role that may publish |
| `signers` | A maintainer may sign any head. An operator may only raise the last number of the newest maintainer version |
| `sources` | Where to look, in order: signed head, release ledger, site |
| `refreshSeconds` | How long a verified release is kept, 60 to 300 seconds |

The [remaining functions](../../build/dispatch-model/src/release-selection.js) fetch,
verify signatures and digests, decode, and apply these fields. The three functions that
verify and decode a record change only in the names of their locals.

[`shortLocals`](../../build/dispatch-model/bootstrap/local-names.mjs) shortens the local
names of these functions when the transform installs them. It parses the result and
compares it with the input.

## Same choices as before

The [test](../../build/dispatch-model/tests/release-selection.mjs) takes both published
translators and gives them the same signed ledgers. Each ledger is generated: real
Ed25519 signatures from maintainers, certified keys, operators, former operators and
strangers, damaged records, missing parts, and failing or malformed replies. Each is
visited four times: first, before the refresh time, after it, and offline.

Both must return the same release, assets and trusted keys, or the same error. They
must also send the same requests in the same order with the same timeouts.

- The [native run](release-selection-native.json) compared 3,000 ledgers, 12,000
  visits and 71,923 requests. All were equal. 285 first visits read a release from a
  head after a delegation, 252 from the release ledger, 554 from the site, and 867
  found nothing.
- The [portable run](release-selection-portable.json) repeats 60 ledgers with the
  translator's own Wasm reader.
- Changing any one of 37 rules changes the result for at least one ledger, so no
  modeled rule is unused.

## A policy change through Prism

`setReleaseRefresh` is in the source editor and in `rebuild_workspace`. Set to 120,
both engines return the same child. It asks the ledger again before 299 seconds, when
the installed image still uses its copy. In the native run, 12 edits outside the bounds or with extra
fields were refused.

The other rules have no edit operation. The compiler also refuses them: six changed
models, for example an operator without the version rule or another ledger, returned
`INVALID_RELEASE_SELECTION`.

`setDraftFrameLimit`, `setReviewPartLimit` and this edit now share one range test,
because a third separate test passes the compiler's size limit. Each keeps its own
range, tested at both ends.

## Hidden rules are refused

The [inventory](release-selection-inventory.json) refused all 13 of these: a changed
function in the library or only in the served file, a signer named in code, a removed
signature or digest check, a second set of rules in code, a removed version rule, an
added certificate issuer, a refresh above the bound, served rules that differ from the
model, code without a model, rules projected from another field, and a compiler
without the check.

## With the integrated #8 build

The change fits `4931d293`. In `bootstrap/studio-review.mjs`, import
`installReleaseSelection` and add one line after the handoff transform:

```js
installHandoffReview(source,lib,host);
installReleaseSelection(source,lib,host);
```

| Build | Before | After |
|---|---|---|
| `lexical.json` | `4931d293…`, 8,353,955 bytes | `9add5e89…`, 8,353,529 bytes |
| Left for both evidence documents | 35,066 bytes | 35,492 bytes |

- The [same comparison](release-selection-combined-native.json) against `4931d293`
  passed on 600 ledgers and all 37 rules.
- The final passes leave these functions unchanged, so the pinned digests hold.
- `tests/stage.mjs` passed 86 native and 86 portable checks on each image and on its
  edited child.
- #35's `testnet-ledger.mjs` applied without a change and gave `21d7a13a…`. Its
  `tests/testnet-ledger.mjs` passed on both engines with no request outside the private
  ledger. That run resolves the image itself from a signed head.
- #30's private journey ran on both engines on `e6cb5288`, the same change before its
  local names were shortened: 26 private writes, 395 staged records compared,
  9 altered private reviews refused, no request outside the private ledger. That image also refuses submissions earlier than #30's report check
  expects, because of the head coverage from #48. #30 updates its check separately.

[A further size pass](nested-locals.md) leaves 72,282 bytes on the same build.

These images are experiments. They approve nothing and replace no operator pin. The
sixteen approvals on `4931d293` name that exact image, so they have to be applied again.

## Run it

```sh
node bootstrap/handoff-review.mjs
node --expose-gc bootstrap/release-selection.mjs
node --expose-gc tests/release-selection.mjs
node --expose-gc tests/release-selection.mjs --portable
node tests/release-selection-inventory.mjs
node --expose-gc tests/stage.mjs --bundle build/release-selection.json
```

For the integrated build, copy the new `lexical.json` to
`build/release-selection-combined.json`, rebuild the original `lexical.json`, then add
`--combined` to the comparison.

## Not covered

- Independent review of the 28 remaining function bodies.
- The public ledger and DNS. Every reply here is a local fixture.
- Chromium. The new editor option was not clicked.
