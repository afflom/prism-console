# Service-side release inventory enforcement (PR #45)

Rebuilds the Prism Pure-Kappa service bundle with `build/dispatch-model/bootstrap/staging-inventory.mjs` so incomplete, out-of-order, headless, or stale release inventories are refused inside Prism admission, kernel-head staging, and release closure verification on both WASM engines—even when a client omits the independent comparison.

## Reviewed images and digests

| Image | Size (bytes) | Headroom vs 8 MiB (`8,388,608`) | SHA-256 |
| --- | ---: | ---: | --- |
| Contributor seed (`build/handoff-files-seed.json`) | `8,358,610` | `29,998` | `41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d` |
| Rebuilt service bundle (`build/staging-inventory.json`) | `8,388,090` | `518` | `c716d36ed48df56647ac3b916dcc7ed9fda3f6b8911632686691058cbb5e142f` |
| Full reviewed candidate (399 items: 1 head + 222 bundle + 176 asset parts) | — | — | `dd6c07ca5f8c68f6f347619fdf609fed933257947c26f7eb03cabe178c62f9d4` (`blake3:3ca1b5ec86dd31f08b37d00e406aeac9b476032b6c482e750f55d411b60b2436`) |
| Compact Control A2 bundle (14 items: 1 head + 2 bundle + 11 asset parts incl. binary `/media/layers.mp3`) | `72,012` | — | `cbe5fbadc117f43ca78d6aeaaff3c0acf0591bfba4eb1a65d68977050200fbb9` (`blake3:c18853ecd8f9d9c91b8a553f3e40302acb554769a15a91b80e51272d6d45a5b6`) |

- Total bundle delta over `handoff-files-seed.json`: **`29,480` bytes**.
- Projected headroom when composed onto PR #8's `89efdfd3` (`46,316` bytes free): **`~16,836` bytes**.
- All changes are Pure-Kappa service/layout-pin updates in `prism-workspace-source.json` and `prism-runtime-library.json` (zero new function slots, zero imperative JS bypasses):
  - `stage.head`: enforces `kernelChunks.length === requiredChunkTags.length`, unique tags, and positional 1-to-1 match.
  - `admission.proof` (phases `1`, `68`) + `admission.anchors` (phases `41`, `69`, `70`) + `edge.resume`: verifies staged kernel heads against actual Rekor-anchored `/kernel/uor-kernel-bundle.json` chunks (ordered `chunkIndex`/`chunkCount`/`tagSha256`/`blake3`, reassembled `kernelBundleBlake3`, and `manifest.sha256`/`manifest.blake3`); reuses existing `ledger.find` and `ledger.retrieveEntries` services and `ledger.assemble`'s `encode`/`text` host observers so string concatenation runs in O(N).
  - `admission.anchors` enforces per-path `0..chunkCount-1` completeness, rejects headless release assets, and reassembles and hashes every asset in `bundle.assets` (both UTF-8 text and binary `bodyBase64` assets).
  - `admission.evaluate` and `release.checkArtifacts`: reject headless release assets while preserving non-release fixture paths and unsealed minimal fixtures.
  - `ledger.head`, `ledger.tags`, `ledger.closure`, `ledger.coverage`: raise chunk-tag cap from `64` to `512` (supporting 220+ chunk bundles) and bind `chunkIndex`/`chunkCount` when present on `staged-uorc-chunk` entries in `ledger.closure`.
- `release.submit` (`87,039` bytes) and `ledger.intoto` (`98,304` bytes) were intentionally left unchanged to honor live Sigstore Rekor's ~100 KB DSSE envelope ceiling.

## Dual-engine results (isolated fixture ledgers, disposable Ed25519 keys)

Command: `node --max-old-space-size=1900 tests/staging-inventory.mjs --bundle build/staging-inventory.json`

Active revision before and after every case on both Native and Portable engines: `daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f` (unchanged; `0` unintended writes and verified unchanged existing staged entry after every refusal). Differing interface chunk index in `/artifacts/console-ui-model.json`: `8`.

| Case | Expected parts | Observed parts | Verdict | Refusal code / status | Closure check | Ledger writes |
| --- | ---: | ---: | --- | --- | --- | ---: |
| Resumable upload (`/manager-app.js#0` of 9, bundle `#0` of 222) | 2 | 2 | Accepted | `stageReleaseArtifact` OK | — | 2 |
| Kernel head missing final bundle part | 222 | 221 | Refused | `INCOMPLETE_RELEASE_ARTIFACT_CLOSURE`: `Head refs incomplete/unordered` | — | 0 |
| Kernel head exchanged parts (orig `requiredChunkTags`) | 222 | 222 | Refused | `INCOMPLETE_RELEASE_ARTIFACT_CLOSURE`: `Empty kernelChunks or requiredChunkTags` | — | 0 |
| Kernel head exchanged parts (updated `requiredChunkTags`, re-signed) | 222 | 222 | Refused | `INCOMPLETE_RELEASE_ARTIFACT_CLOSURE`: `Head refs incomplete/unordered` | — | 0 |
| Interface part from installed revision (alone) | 399 | 1 | Refused | `INCOMPLETE_RELEASE_ARTIFACT_CLOSURE`: `Release assets require kernel-head and bundle inventory` | `false` | 0 |
| Interface part from installed revision (substituted in full inventory) | 399 | 399 | Refused | `INCOMPLETE_RELEASE_ARTIFACT_CLOSURE`: `Asset mismatch` | `false` | 0 |
| 1 of 9 controller parts (alone) | 399 | 1 | Refused | `INCOMPLETE_RELEASE_ARTIFACT_CLOSURE`: `Release assets require kernel-head and bundle inventory` | `false` | 0 |
| 1 of 9 controller parts (with kernel head) | 399 | 2 | Refused | `INCOMPLETE_RELEASE_ARTIFACT_CLOSURE`: `Exactly one staged kernel-head and its bundle chunks must be closed together` | `false` | 0 |
| 1 of 9 controller parts (in full inventory) | 399 | 391 | Refused | `INCOMPLETE_RELEASE_ARTIFACT_CLOSURE`: `Missing chunk` | `false` | 0 |
| Missing 2nd part of `/mcp-snapshot.json` | 399 | 398 | Refused | `INCOMPLETE_RELEASE_ARTIFACT_CLOSURE`: `Missing chunk` | `false` | 0 |
| Control B: valid 399-part inventory + empty `console-ui` concern | 399 | 399 | Refused | `EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN` | — | 0 |
| Control A1: full 399-part matching inventory + admissible ops | 399 | 399 | Refused (pre-existing cap) | `-32602`: `Payload >= 85 KB` (passed `admission.evaluate` & `admission.anchors`) | — | 0 |
| Control A2: compact `< 85 KB` matching complete inventory | 14 | 14 | Accepted | `ready_to_sign` | `true` | 1 |

Both engines agreed identically on every case, part count, refusal code, closure verdict, write count, and active revision.

## Inventory validation vs overall release verdict

Inventory completeness and bundle matching do **not** bypass unrelated admission rules:

- **Control B** submitted the exact same valid 399-part matching inventory with an empty `{op: "upsert_concern", prism: "console-ui"}` operation. It was refused with `EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN` (not `INCOMPLETE_RELEASE_ARTIFACT_CLOSURE`), with `0` ledger writes and unchanged active revision.
- **Control A1** passed both `admission.evaluate` and `admission.anchors` (verifying all 222 bundle parts and all 42 assets byte-for-byte) before hitting `release.submit`'s pre-existing `87,039`-byte (`Payload >= 85 KB`) Rekor envelope cap. Submitting a 399-row inline `stagedArtifacts` inventory (~240 KB) to live Rekor remains a separate payload-compaction/limit follow-up.
- **Control A2** verified end-to-end acceptance (`ready_to_sign`, `1` ledger write, `prism_verify_countersign_closure` `verified: true, allClosed: true, candidateBound: true`) for a complete `< 85 KB` matching bundle including binary `/media/layers.mp3`.

## Independent evidence checks preserved

- `tests/stage.mjs --bundle build/staging-inventory.json`: `86` independent checks on Native and `86` on Portable.
- `verifier/audit.mjs`: `48` audit vectors + batches on Native and Portable.
- `tests/closure.mjs` minimal unsealed fixtures: passed on Native and Portable.
- `tests/admission-parity.mjs --bundle build/staging-inventory.json`: `recordConsistent: true`, identical Native and Portable results (pre-existing `40` open differences unchanged relative to `handoff-files-seed.json`).
- Composition check: `installAdmissionParity` followed by `installStagingInventory` compiled cleanly on `build/bundle.json` (`delta = 31,715` bytes).

## Reproducing

From `build/dispatch-model` (with `node v22.23.2` and `build/handoff-files-seed.json` present):

```sh
node --max-old-space-size=1900 bootstrap/staging-inventory.mjs
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/staging-inventory.json
node --max-old-space-size=1900 tests/staging-inventory.mjs --bundle build/staging-inventory.json
```

For integration onto another contributor image (such as #8), import `installStagingInventory(source, lib, host, assetPaths)` from `build/dispatch-model/bootstrap/staging-inventory.mjs`. Note for #8: because `ledger.head`, `ledger.tags`, `ledger.closure`, and `ledger.coverage` raise the bundle tag cap from `64` to `512`, `verifier/ledger.mjs` line 134 (`Array(65)`) should be updated to `Array(513)` if integrating into `build/bundle.json`.
