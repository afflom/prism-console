# Complete Testnet verdict and inventory reconciliation (PR #26)

Work branch: `migration/testnet-verdict`. Branch base: `8398980`. Candidate:
`build/dispatch-model/build/handoff-files-child.json`, SHA-256
`197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`.

Environment: Node.js 22.23.4, native and portable Wasm kernels, local Chromium and the isolated
fixture ledger. **This is a fixture run, not a hosted deployment or production activation.** No
tokens or private material are recorded.

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
node --max-old-space-size=1900 tests/testnet-verdict-review.mjs
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/handoff-files-child.json
```

`first-build.mjs` keeps child SHA-256 `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`;
staging passes 86 native and 86 portable checks.

## Acceptance 1 — suite revision, case IDs and historical 29/44/52 reconciliation

Current fixture report from the isolated child (`handoff-files-child.json`, 1.52.0 / kernel 7.9.0):
`uor.testnet.hoare-witness.v2`, suite revision
`blake3:0fa173462115f0cda4bf7b0f3f28fd1c50d5441d751c46661916c1f7b2d5e4ec`, definitions kappa
`blake3:72296643481d848cc5f5d5839675b2678cfbf0d05e788eac223367ef6a40d0fb` (also matching the
manager-app `testnetReview.policy.definitions` value), rule-table kappa
`blake3:3043278960aed40dd5333c459c05722dda141f49cfea6162d3ba13baf4467e9a`, 42 ranks, 22 closure
gates, 52 caught of 52. The 52 named case IDs are `D-1` through `D-52` (including the dynamically
tested `D-dynamic-rule-table` extension row with `tested: 0, caught: 0`).

| Run / observation | Environment | Suite revision | Case IDs | Reported defect population |
|---|---|---|---|---|
| development (fixture execution) | isolated child 1.52.0 / 7.9.0, native and portable | `blake3:0fa173462115f0cda4bf7b0f3f28fd1c50d5441d751c46661916c1f7b2d5e4ec` | `D-1`..`D-52` published with case kappas | 52 caught of 52 |
| qualification (archived summary) | 1.51.0 archived snapshot summary | not published in archived summary | not published | 29 |
| hosted/public (summary observation) | public/hosted endpoint summary, kept separate from the fixture execution | not published in summary observation | not published; summary exposes no per-case results | 44 |

Historical reconciliation is therefore **count-only** and does not invent case IDs: the archived
qualification summary reports 29 defects, the archived/public summary reports 44 (the 7.8.0 source
confirms 44 definitions), and the current fixture suite reports 52 with explicit IDs and kappas.
The arithmetic deltas are 15 (29 -> 44) and 8 (44 -> 52); added-case ID lists are not recoverable from
the archived or public summary observations, so they are recorded as unavailable rather than mapped
onto current IDs. The current snapshot qualification record (`plantedDefectsTested: 52`,
`plantedDefectsCaught: 52`, `closureGates: 22`) is reported separately from both historical counts.

See the [public observation and independent witness checks](testnet-witness.md) for the live
comparison, definition labels from the 7.8.0 source and the emitted browser graph guard. Set
`CHROMIUM_PATH` to select a local Chromium executable for this review.

## Acceptance 2 — anomaly and user-change rejection

`verifier/testnet-verdict.mjs` derives `uor.testnet.verdict.v1` from the expected 52-case inventory
and observed results. Each mutation of the green run was refused with the corresponding reason:

| Case | Reason | Detail |
|---|---|---|
| missing | `missing` | `D-17` omitted |
| duplicate | `duplicate` | `D-5` appears twice |
| skipped | `skipped` | `D-3` marked skipped |
| unexpected | `unexpected` | `D-999` added |
| stale suite | `stale` | expected suite revision differs from `blake3:0fa173…` |
| stale case | `stale` | `D-6` case kappa altered |
| failed | `failed` | `D-7` caught false |
| unobserved | `unobserved` | `D-8` has no boolean outcome |
| user unobserved | `unobserved-user-change` | empty-operations report (`userOperationsEvaluated: false`) is refused even though server defect `allPassed` is true |
| user inadmissible | `user-change-not-admissible` | `operationsAdmissible: false` |
| contradictions | `contradictions` | non-empty `userContradictions` |

The green derived verdict requires an observed admissible user change with zero contradictions in
addition to all 52 expected cases observed once and caught.

## Acceptance 3 — consumers, identical verdict and misleading telemetry

The same derived case inventory and verdict fields were exercised across all four consumers:

| Consumer | Green result | Evidence |
|---|---|---|
| Browser | `manager-app.js` `summarizeJourneys` executed in a local Chromium page over the 52 derived case IDs | `allPassed: true`, `passed: 52`, `total: 52`, `expectedJourneys: 52`, `executedJourneys: 52`; missing/duplicate/unexpected/failed/unobserved/skipped mutations all `allPassed: false` |
| MCP | `prism_verify_testnet` for admissible operations | `allPassed: true`, `userAdmissible: true`, `userContradictions: []`, `operationsKappa: blake3:03aa60b9…`, portable report equals native |
| SCM | `prepareGraphDeltaStatement` + signed `submitGraphDelta` with bound telemetry | admissible prepared statement; queued candidate `3f28651b144fe93c17ed7b18c31b1f94333da1fd4641bde271fd72b1d8cc04bc000c5fa09932090c`, status `ready_to_sign`, queued operations=2, telemetry returns the same suite revision |
| Telemetry | `goodReport.cloudEvent` | id `uor-testnet-1.52.0-0fa173462115f0cd`, source `uor://uor/prisms/otel`, type `foundation.uor.admission.observer.verified.v1`, data `allPassed: true`, 52/52, matching suite revision and rule-table/closure counts |

Misleading telemetry refusal:

- Failing user change (`upsert_concern` with missing payload fields) alongside telemetry claiming
  `allPassed: true` and `userAdmissible: true`: `evaluateGraphDelta` returns
  `EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN`; `prism_verify_testnet` returns `allPassed: false`,
  `userAdmissible: false`; `prepareGraphDeltaStatement` returns `ADMISSION_REJECTED`; a signed
  `submitGraphDelta` carrying the same batch is rejected with `EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN`.
- Fabricated defect count (51/52 caught while claiming `allPassed: true`): `evaluateGraphDelta`,
  `prism_verify_testnet`, `prepareGraphDeltaStatement`, `prism_mutate` and signed `submitGraphDelta`
  all refuse with `FABRICATED_VERIFIER_EVIDENCE_FORBIDDEN`; the SCM queue length is unchanged.

## Limits

- Runtime, browser page and Rekor ledger are isolated fixtures; no hosted publisher admission or
  production activation is claimed.
- The browser check evaluates the bundle's `summarizeJourneys` function in a local Chromium page over
  the derived 52-case verdict inventory; the full 37-journey app self-test is covered by the
  separate journey suite.
- Historical 29/44 populations are reconciled by reported counts only; their case IDs, kappas and
  suite revisions were not published in the archived/public summary observations and are not inferred.
