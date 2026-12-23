# `ensureLocalCustodyKey` boundary review

This reviews the 66 open callbacks of `ensureLocalCustodyKey` on the common
input `e78f20a3` (`/manager-app.js`). No image changes.

| | Callbacks |
| --- | ---: |
| Pure shared helpers cleared (`reviewedSigningHelpers`) | 26 |
| Still decide custody, proposal-qualification, selection, signing, or workflow order | 40 |
| Open target callbacks on `e78f20a3` (after `1aa55a1`) | 412 → **386** |
| Generic callbacks on `e78f20a3` (after `1aa55a1`) | 566 → **592** |

Every cleared callback is bound to its exact SHA-256 digest and enclosing
top-level owner function in
[signing-helpers-review.mjs](../../build/dispatch-model/verifier/signing-helpers-review.mjs)
and enforced by `verifier/host-sites.mjs` and `tests/composed-review.mjs`.
Pre-issuer images (including `352aa7f3`) do not receive these clearances.

## Shared helpers cleared (26)

| Adapter | Owner | Category | What it does |
| --- | --- | --- | --- |
| `journeyOwner` | `journeyOwner` | `generic-encoding` | takes first 3 `/`-delimited segments of issued certificate subject |
| `changeKey` | `changeKey` | `generic-encoding` | JSON tuple key `[prism, op, payload.id ?? uri ?? null]` |
| `patchSeries` | `patchSeries` | `generic-encoding` | JSON tuple key `[proposerUri, targetVersion, op, prism, payload.id]` |
| `patchNumber` + `(anonymous)` | `patchNumber` | `generic-display` | counts ordinal in same `patchSeries` with `proposalLogIndex <=` current |
| `deriveDraftKey` | `deriveDraftKey` | `generic-crypto` | SHA-256 of non-extractable Ed25519 signature over `signing.terms.keyLabel + subject` |
| `queueControls` + `(anonymous)` | `queueControls` | `generic-display` | renders pager buttons from `signing.queue.pages` and `config.scmReview.pageSize`, updates `queueOffset` and reloads |
| `i`, `(anonymous)` (×2) | `countersignParts` | `generic-interpreter` / `generic-host` | filters present `artifactUuid` and sorts by `signing.staging.last` order |
| `o`, `(anonymous)` | `signAndPromoteProposal` | `generic-display` | curried status forwarder `w => (n, of) => f(w, {n, of})` |
| `(anonymous)` (×2) | `reviewDecision` | `generic-host` / `generic-interpreter` | projects `approverUri` and reads `graphValue(b, h)?.length` |
| `k`, `h`, `log`, `version`, `(anonymous)` | `visibleProposals` | `generic-host` / `generic-display` | `Object.hasOwn` lookup, numeric log index, `cmpSemver`, and signed direction comparator |
| `(anonymous)` (×2) | `stageRelease` | `generic-encoding` / `generic-host` | projects `tagSha256` and `[t, k[t]]` pairs |
| `(anonymous)` (×2) | `signAndSubmitDraft` | `generic-display` | forwards `progress` and `awaitSubmit` status events |
| `(anonymous)` (×2) | `refreshScmDrafts` | `generic-display` / `generic-host` | delegates `personalDraft` view rendering and projects `complete` |

## Hard-coded decisions left open (40)

| Owner | Count | Decides in code | Missing in the model |
| --- | ---: | --- | --- |
| `ensureLocalCustodyKey` | 1 | custody reuse vs Ed25519 keygen, active vs append notification | custody bootstrap workflow |
| `countersignParts` | 3 | adaptive credit-window loop, prepare/verify/sign/submit sequence | countersign batch workflow |
| `signAndPromoteProposal` | 4 | maintainer guard, candidate lookup, countersign/promote orchestration | promote proposal workflow |
| `reviewDecision` | 1 | promotable threshold check and blocked status calculation | review decision rule |
| `changedTargets` | 2 | promoted-chain traversal, cycle guard, operation conflict collection | rebase conflict traversal |
| `reviewRebase` | 1 | conflict refusal and `confirm()` rebase prompt | rebase confirmation policy |
| `visibleProposals` | 2 | filter/order DOM fallback selection and search substring matching | queue filtering spec |
| `reviewedProposal` | 2 | `renderedProposals` equality guard and actionable candidate lookup | reviewed selection rule |
| `signReviewedRow` | 1 | `isTrusted`/lock/busy guard, reload, sign dispatch, error text | row sign handler |
| `dismissScmDraft` | 2 | draft-key fallback and dismiss call orchestration | dismiss draft workflow |
| `setScmNamespaceScope` | 1 | scope toggle, panel visibility, CSS class toggle, auto-refresh | namespace scope UI rule |
| `refreshPersonalNamespacePrisms` | 4 | personal prism fetch, error retention, item rendering | personal prisms view |
| `signAndPublishPersonalDraft` | 4 | publish flow, best-effort dismiss warning, URI match | personal publish workflow |
| `stageAsset` | 1 | chunked upload loop, statement prep, signing and receipt check | asset staging workflow |
| `stageRelease` | 1 | asset iteration, bundle staging, head request orchestration | release staging workflow |
| `signAndSubmitDraft` | 4 | submitter guard, personal dispatch, live/draft checks, signing hooks | draft submit workflow |
| `refreshScmDrafts` | 6 | auth gate, personal/system partition, status retention, completeness check | draft refresh workflow |

## Reproduce

From `build/dispatch-model` with `build/issuer-transport.json` (`e78f20a3`)
and `build/combined-paths.json` (`352aa7f3`) extracted:

```sh
node tests/signing-helpers-review.mjs
node tests/account-control-review.mjs
node tests/account-setup-review.mjs
node tests/edge-identity-review.mjs
node tests/worker-dispatch-review.mjs --refusals
node tests/interaction-dispatch.mjs
node tests/combined-assembly.mjs --parent && node tests/combined-assembly.mjs --refusals
node ../../.github/acceptance.test.mjs
```
