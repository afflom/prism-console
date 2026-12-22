# Verified Preview Reuse (`prism.preview-reuse.v1`)

This document records the dependency-closure and owner-bound preview reuse
engine implemented for PR #7 (`migration/preview-reuse`). All measurements were
collected in a local fixture harness with disposable Ed25519 keys and external
`fetch` disabled. No real credentials or private account records were used.

## Architecture

- **Dependency-closure graph (`build/dispatch-model/verifier/preview-reuse.mjs`)**:
  Indexes every compilable unit into a cycle-safe directed graph covering all
  `772` units of `handoff-files-child.json` (`24` source models, `3` derived
  compiler sections, `736` runtime/compiler services, and `9` emitted asset
  projections). Computes each unit's `directDeps`, `transitiveDeps`,
  `reverseDependents`, and BLAKE3 `closureDigest`.
- **Owner- and authority-bound reuse keys**:
  Every cache entry is keyed by `blake3(canonical({ type, owner,
  authorityDigest, compilerKernelSha256, libraryBlake3, nodeId, closureDigest,
  view }))` inside an owner-partitioned cache (`Map<owner, Map<key, entry>>`).
  Every lookup re-checks `owner`, `authorityDigest`, `compilerKernelSha256`,
  `libraryBlake3`, `closureDigest`, and `view`. Revoked authorities fail closed
  with `REVOKED_AUTHORITY_CACHE_FORBIDDEN` before cache lookup.
- **Cold release guarantee**:
  Release views (`bundle`, `handoff`, `component`, `receipt`, `artifact`) and
  `reuseEnabled: false` always bypass the cache (`cacheHits === 0`,
  `forcedCold === true`) and execute the full compiler kernel.
- **Kernel work instrumentation (`instrumentHostScript` / `measureKernelWork`)**:
  Wraps `instantiateKernel` in memory only (without mutating the bundle or Wasm
  bytes) to count exact `uor_host` import calls across both Native and Portable
  Wasm engines.

## Work Measurements (`handoff-files-child.json`)

| Scenario | Total units | Reused | Recomputed | `uor_host` import calls | Duration (ms) |
|---|---:|---:|---:|---:|---:|
| Cold preview (`view: 'graph'`, `uor://alice`) | 772 | 0 | 772 | 115,536,525 | 20,365.99 |
| Unchanged preview (warm cache, `uor://alice`) | 772 | 772 | 0 | 0 | 20.76 |
| Single nested edit (`setControlLabel` on `console-ui-model.json`) | 772 | 746 | 26 | 115,536,525 | 20,519.97 |
| Repeated single nested edit (warm cache) | 772 | 772 | 0 | 0 | 19.81 |

**Observed compiler boundary**: `compiler.lower` (slot 778) currently lowers
`compiler.servicePrograms`, `compiler.lexicon`, `compiler.vectorPrograms`,
`interactions`, and `compiler.machineProgram` unconditionally before
`compiler.inspect` (slot 779) selects `view`. The preview reuse engine skips
redundant kernel invocations completely on unchanged previews (0 calls vs
115,536,525 calls, ~981x faster) and restricts closure invalidation on a single
nested UI edit to 26 of 772 units (746 reused). Avoiding the remaining
115,536,525 `uor_host` calls on a *dirty* edit requires splitting
`compiler.lower` inside a future compiler revision.

## Invalidation & Account Isolation

| Case | Reused | Recomputed | Expected & observed |
|---|---:|---:|---|
| Rule change (`compiler.record.BuildLineage`) | 763 | 9 | Target + all 8 transitive reverse dependents invalidated |
| Kernel change (`handoff-files-seed.json` vs `child`) | 0 | 772 | 100% invalidated |
| Model change (`setTitle` on `console-ui-model.json`) | 746 | 26 | Model, `section:machines`, and dependents invalidated |
| Authority role change (`contributor` -> `operator`) | 0 | 772 | 100% invalidated |
| Authority key rotation (new Ed25519 key) | 0 | 772 | 100% invalidated |
| Publisher directory digest change | 0 | 772 | 100% invalidated |
| Revoked authority | — | — | Refused (`REVOKED_AUTHORITY_CACHE_FORBIDDEN`) |
| Cross-account reopen (`uor://bob` with `uor://alice` warm at 3,921 entries) | 0 | 772 | Zero reuse from Alice; Alice partition untouched at 3,921; Bob repeat reused 772/772 (772 entries) |

Key-binding assertions verified that changing any of `owner`,
`authorityDigest`, `compilerKernelSha256`, `libraryBlake3`, `closureDigest`, or
`view` yields a distinct BLAKE3 reuse key.

## Cold Release Builds (Preview Reuse Disabled)

Even with both `uor://alice` and `uor://bob` preview caches warm and
`reuseEnabled: true` passed to `evaluatePreview`, `view: 'bundle'` forced cold
compilation (`forcedCold: true`, `cacheHits: 0`) on both engines:

| Profile | Engine | Bytes | SHA-256 | `uor_host` calls | Duration (ms) |
|---|---|---:|---|---:|---:|
| Baseline (`handoff-files-child.json`) | Native | 8,359,128 | `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd` | 120,319,802 | 24,877.39 |
| Baseline (`handoff-files-child.json`) | Portable | 8,359,128 | `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd` | 120,319,802 | 63,269.98 |
| Lineage (`compiler-release-lineage.json`) | Native | 8,361,062 | `00717d97b74f9b714e7409ae1b6a56a147b09d3ebb698688daa3b54a7352658e` | 120,367,882 | 22,706.41 |
| Lineage (`compiler-release-lineage.json`) | Portable | 8,361,062 | `00717d97b74f9b714e7409ae1b6a56a147b09d3ebb698688daa3b54a7352658e` | 120,367,882 | 68,172.83 |

The baseline cold release build also passed independent reconstruction via
`reviewWorkspaceObservation` (`verifier/workspace-observation.mjs`).

## Reproduction

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/handoff-files-child.json
node --expose-gc --max-old-space-size=1900 tests/preview-reuse.mjs
```
