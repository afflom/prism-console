# Editor preview reuse

The contributor verifier keeps the last successful preview per workspace owner in memory. A repeated request returns a copy of the compiler output, including the edited graph and checkpoint. Closing a workspace can clear the partition even while compilation is running. The hosted editor still needs to adopt this path.

## Reproduce

Run the [contributor build](../README.md#reproduce-the-contributor-build) and install the locked verifier dependencies. In `build/dispatch-model`, run

```sh
node --test tests/preview-cache.mjs
node --max-old-space-size=1900 tests/preview-reuse.mjs
```

The first command runs the cache regression tests in CI. The second uses the actual compiler and disposable keys with external fetch disabled. It also builds two complete release fixtures on both engines.

## What is reused

The cache binds the full input bundle, kernel bytes, runtime library, ordered edits, engine, view, compiler callback, host, owner, role, public key and directory revision. The caller must supply the current authenticated authority on every request. Revocation is checked before lookup. The cache is process-local and does not persist credentials.

Only an unedited graph or a mapped navigation edit is eligible. Unknown operations, transport edits, release views and explicitly disabled reuse invoke the compiler every time. Supply actual operations through `edits`. A separate source override cannot be compiled by this API and is rejected.

A hit returns a copy of the previous result. A miss runs the full kernel. For a route edit, the dependency index retains closure records for unchanged units and recomputes the changed model and its reverse dependents. Changes to graph edges trigger a full index rebuild. The compiler receives the ordered edits and the verifier checks the base source, resulting source, operations and checkpoint digest before committing the result. A throw, refusal or invalid checkpoint cannot populate the cache.

## Measurement

The fixture starts with the `home-open-explorer-btn` route set to `explorer` and edits that route to `testnet`. The test compares the entire repeated result against a fresh uncached compilation. It reopens the same model under another owner and measures the first and second request separately.

| Request | Closure records retained | Closure records calculated | Kernel host calls |
| --- | ---: | ---: | ---: |
| Initial preview | 0 | 772 | 115,425,798 |
| Same request | 772 | 0 | 0 |
| Route changed to Testnet | 746 | 26 | 115,425,888 |
| Same Testnet request | 772 | 0 | 0 |
| Independent cold comparison | 0 | 772 | 115,425,888 |
| New owner | 0 | 772 | 115,425,888 |

The edited source digest was `blake3:ee03e5712441f0aa6d67e8b0c42f9545506af7b6247a283c1587a70414dab0d7`. The 746 retained records save dependency calculations. Partial Wasm lowering for edited previews remains future work.

The cold release checks compare native and portable bundles with the pinned baseline and lineage digests in the contributor build. The baseline also passes through the independent workspace verifier. This fixture makes no publisher admission claim.
