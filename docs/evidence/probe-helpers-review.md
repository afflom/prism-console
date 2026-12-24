# `browserSamples` boundary review

This reviews the 26 open callbacks of `browserSamples` on the common input
`e78f20a3` (`/manager-app.js`; same functions on `51a56416`). No image changes.

| | Callbacks |
| --- | ---: |
| Pure nested helpers cleared (`reviewedProbeHelpers`) | 17 |
| Still implement application probe operations or orchestration | 9 |
| Open target callbacks on `e78f20a3` (after `d80ba79`) | 352 → **335** |
| Generic callbacks on `e78f20a3` (after `d80ba79`) | 626 → **643** |

Every cleared callback is bound to its exact SHA-256 digest and enclosing
top-level owner function in
[probe-helpers-review.mjs](../../build/dispatch-model/verifier/probe-helpers-review.mjs)
and enforced by `verifier/host-sites.mjs` and `tests/composed-review.mjs`.
Pre-issuer images (including `352aa7f3`) do not receive these clearances.

## Pure nested helpers cleared (17)

| Adapter | Owner | Category | What it does |
| --- | --- | --- | --- |
| `h` | `intentFaults` | `generic-crypto` | slices `releaseDigest(UOR_TE.encode(canonJsonStr(x)))` by model range `j` |
| `(anonymous)` (×5) | `intentFaults` | `generic-host` | binding operation filter, binding/elementBindings/prism lookup, `journey` projector |
| `(anonymous)` | `applyIntentFaults` | `generic-interpreter` | checks whether journey probe contains measure check tag `l` |
| `(anonymous)` (×5) | `applyIntentFaults` | `generic-host` | check tag match, `id`/`journeys` projectors, ID equality, journey membership filter |
| `(anonymous)` | `applyIntentFaults` | `generic-display` | renders fault detail via `journeyText(k, f)` |
| `(anonymous)` | `runInPrismTestnet` | `generic-transport` | `r => r.json()` response parser |
| `g`, `(anonymous)` (×2) | `runInPrismTestnet` | `generic-host` | filters `b.userJourneys` by flag `p` and projects `r.pass` |

## Application callbacks left open (9)

| Owner | Callback | Decides in code |
| --- | --- | --- |
| `probeSources` | `trial` | runs GraphQL trial query with `OP_TEMPLATES` lookup |
| `probeSources` | `stream` | reads and extracts stream entities |
| `probeSources` | `compile` | runs live compilation and workspace request |
| `probeSources` | `peer` | invokes `runCrossOsUserInteropCheck()` |
| `probeSources` | `open` | invokes `openBrowserUri(uri, false, null, false)` |
| `probeSources` | `form` | invokes `loadSchemaStudio()` |
| `intentFaults` | `intentFaults` | intent-contract fault computation logic |
| `applyIntentFaults` | `applyIntentFaults` | attaches intent faults to journey results |
| `runInPrismTestnet` | `runInPrismTestnet` | Testnet self-test orchestration and report assembly |

## Reproduce

From `build/dispatch-model` with `build/issuer-transport.json` (`e78f20a3`)
and `build/combined-paths.json` (`352aa7f3`) extracted:

```sh
node tests/probe-helpers-review.mjs
node tests/interaction-helpers-review.mjs
node tests/signing-helpers-review.mjs
node tests/account-control-review.mjs
node tests/account-setup-review.mjs
node tests/edge-identity-review.mjs
node tests/worker-dispatch-review.mjs --refusals
node tests/interaction-dispatch.mjs
node tests/combined-assembly.mjs --parent && node tests/combined-assembly.mjs --refusals
node ../../.github/acceptance.test.mjs
```
