# Compile targets and artifact roles evidence (PR #6)

Work branch: `migration/compile-targets`. Base revision: `f2e245c6d75dc984fed267ac427695a599b8059d`.
Fixture candidate: `build/dispatch-model/build/handoff-files-child.json`,
SHA-256 `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`
(kernel SHA-256 `e60b1251eb3fd632fb8f0bcc54691e4217d5228b8e94ba9f4c8d6f3cbc60896c`).

Environment: Node.js 22.23.4, local fixture build with external fetch disabled. Not a publisher run;
no release signature or activation is claimed.

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/handoff-files-child.json
node --max-old-space-size=1900 tests/compile-targets-review.mjs
```

## Acceptance 1 — source validation and both-engine compilation

- All **9 built-in Prism models** compile through MCP `prism_compile compile_wasm` on both native and
  portable engines; every result is valid WebAssembly with matching SHA-256 and identical bytes on
  both engines.
- A changed `prism-testnet` transition (`Idle` + `summon`: target `Active → OfflineReady`) compiles to
  a **445-byte** guest (`sha256 8ce936a2f12ede11202999f53e6bb6f73c5b336733551e75fe996c595be5d1b0`,
  `blake3:0b9b3a9406faa3df3c141d00fcbf6ea67166436d4294415868babbf7610ff7c2`). Executing `uml_step(Idle, summon)`
  returns `OfflineReady`; the original guest returns `Active`. `prism_run_app` executes the changed
  model to `nextStateName: OfflineReady` on both engines with the same wasm digest and model kappa
  (`blake3:2a617bf1728e2e5033c1961b01a43d6d755fde9210e988c250ebdb041dc3c842`).
- GraphQL `compilePrismWasm` returns the same `compiled: true`, `blake3` and `sha256` as MCP on both
  engines.
- Source validation runs before facet translation: a bare URI model (`{prism, uri}` without facets)
  is rejected with HTTP status **422**, `compiled: false`, `code: SEMANTIC_VALIDATION_FAILED`,
  contradiction `EMPTY_MANDATORY_FACET`, and no `wasmBase64`.
- Conflicting transitions (same from/event with a different destination) are rejected by both
  `compile_wasm` and `prism_run_app` on both engines with status **422**, `compiled: false`, no
  `wasmBase64`, contradiction `UML_AMBIGUOUS_TRANSITION`.

## Acceptance 2 — every target rebuilt from declared inputs and matched to receipts

`reviewCompileTargets` recomputes every digest from bytes and rejects any discrepancy:

| Target | Observed |
|---|---|
| Receipt bundle bytes | 8,359,128 bytes; `blake3:4d260f0b2481b7929c4c73f00758269c15d8a2937c623ce8cf5628e0a0b28d6e` |
| Outputs | 42 assets; every asset's recomputed BLAKE3 equals `receipt.outputs` exactly |
| Parent | `daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f` in source, receipt and subject |
| Source / library | `blake3:8a59e62d1c26c5497ea76c3ee1e758aec8ced2611430d2eda3f8008cdc077c07` / `blake3:eb1ceb84232a6b8879e25a15e902ee7087c1fab6508ba98864a6684c6568de82` |
| Kernel | 830 functions, 1,659,905 bytes, `sha256 e60b1251…`, `blake3:98a48aee…`; valid WebAssembly; receipt, manifest and kernel-manifest agree |
| Machine component | independently assembled 1,662,185 bytes, `blake3:0ad9966d04f3f715a5d01720b66ddd9483c222fe0ebf2121aa135d7507cc626c`; matches manifest and receipt |
| Rule table | `blake3:3043278960aed40dd5333c459c05722dda141f49cfea6162d3ba13baf4467e9a`; canonical kappa recomputed and matched to receipt/manifest |
| Telemetry | observer model `blake3:49eebfb6a4d4cc187d5de9f6fbccd73f44f7efeeac9a3f932c3332d253f3ac5b`; emission policy `blake3:6e30666c9891b02a4ba281f5fa8d496f34e908c2f2af64885bc8f850bc20956f`; runtime coverage `{modeledFunctions:830, importedOrMixed:0, inheritedHandlers:0, inPrismRuntimeComplete:false, graphicalAuthoringOnly:false}` |
| Manager / edge adapter / served HTML | `blake3:448764ef…` / `blake3:2a11ca8c…` / `blake3:16322f28…`; `reviewAdapters` attribution and `verifyViews` HTML/CSS derivation match assets |
| Release subject | `blake3:1f3aac3a1a1ca3af3b69e56f8a0b606ca535561377df220172c63c6167b6ed9c`; `identify` recomputed and matched |

### Two model identities reported by the audit

The audit observed a mismatch between a promoted telemetry model digest and the manager/app manifest
digest. The current candidate separates and binds two distinct model roots with complete traces:
- **Edge kernel host model** `blake3:7818f152f0a9feb1eccb27f77aba60ad1755442726e466e2a8da3c362d7dcab2`:
  canonical `/artifacts/edge-wasm-host-model.json` (minus `modelKappa`) → `/artifacts/edge-kernel-manifest.json` → `manifest.modelKappa` → kernel/receipt host interface.
- **Console UI model** `blake3:959440e66431f9805986c88b46016494fb3c9cbab41c2e16feef51ffbf495432`:
  canonical `/artifacts/console-ui-model.json` (minus `modelKappa`) → `/artifacts/prism-app-bundle-manifest.json.modelKappa` →
  `Source Model Kappa` headers in `/manager-app.js`, `/sw.js`, `/brand-theme.css`, meta in `/index.html` →
  `receipt.app.modelKappa` and `receipt.reviewSubject.modelKappa`.

Both kappas are recomputed from canonical JSON and must remain distinct; no cross-reference conflates them.
The independent derivation `verifyFormDistribution` rebuilt all **830 functions, 81 transitions and 42 assets**
byte-for-byte; `verifyViews` recomputed the HTML (`sha256 06bc3cb8…`, 193 controls, options 9/4/736) and CSS
(`sha256 19ed45e2…`).

## Acceptance 3 — rejections and rendered controls

Eight negative receipt cases were rejected: missing output entry, removed asset, stale/changed Wasm
byte, changed manager model-kappa header, changed edge manifest, changed telemetry model kappa and
changed rule-table kappa (plus changed model/source consistency). Separate tool refusals on both
engines:
- **Ambiguous transitions**: `compile_wasm` and `prism_run_app` return HTTP 422 `UML_AMBIGUOUS_TRANSITION`.
- **Wrong media**: `prism_render_media` with `application/x-unknown` returns HTTP 406,
  `refused: true`, `rendered: false`, `code: UNSUPPORTED_MEDIA_TYPE`.
- **Fetch-only handler in manager role**: `prism_assemble_bundle` with `self.addEventListener("fetch", ...)`
  provided as `/manager-app.js` returns `assembled: false`, `admissionPassed: false`,
  `ARTIFACT_ROLE_MISMATCH_FORBIDDEN` (“The console manager carries a service worker fetch handler (Rank 42 / Gate 22)”).

Rendered controls: 193 rendered `data-uor-*` controls exactly match the 193 `elementBindings`
(7 model attributes each), all 162 interaction targets exist in the document, and the manager embeds
the exact model `interactions`/`interactionFlows` in `wireEvents()` plus the 33 `rowControls`
dynamic-control contracts. Option inventories: 9 state transitions, 4 reader limits, 736 runtime
projections.

Limits: fixture-only evidence. Publisher staging, independent evidence attachment and stable
activation remain separate work items (#31–#38).
