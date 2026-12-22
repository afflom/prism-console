# Prism Console

**[Choose an open contribution in the migration map](MIGRATION.md)** and push your changes to that task’s existing PR branch.

The team is developing Prism 1.52.0 here while contributors and maintainers onboard at [prism.uor.foundation](https://prism.uor.foundation). The publisher is `uor://uor.foundation`. After migration, this repository will serve as a non-authoritative mirror. Prism builds and runs independently of this repository's hosting service.

## Reproduce the contributor build

Use Node.js 22.23.2, the version tested with this snapshot. From the project root, run

```sh
node --max-old-space-size=1900 first-build.mjs
```

This command uses Node alone. It invokes the bundled development compiler with external fetch disabled, applies the four baseline model edits, and checks the resulting 8,359,128 bytes against SHA-256 `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`. The output is `build/dispatch-model/build/handoff-files-child.json`.

## Make a model change

Try extracting two new compiler records, `CompilerIdentity` and `KernelIdentity`.

```sh
node --max-old-space-size=1900 first-build.mjs build/dispatch-model/models/compiler-release-lineage.json
```

The example produces SHA-256 `00717d97b74f9b714e7409ae1b6a56a147b09d3ebb698688daa3b54a7352658e`. Copy the example to your own file to try different operations. Each run appends your edits to the baseline and saves a separate bundle under `build/dispatch-model/build/local-<sha256>.json`.

## Where to contribute

[CONTRIBUTING.md](CONTRIBUTING.md) covers the ways in, and the [architecture index](ARCHITECTURE_INDEX.md) shows which part owns what.

The [active workspace](build/dispatch-model/) contains the current [model edits](build/dispatch-model/models/), [compiler bootstrap](build/dispatch-model/bootstrap/), [runtime source](build/dispatch-model/src/), [tests](build/dispatch-model/tests/) and [independent verifier](build/dispatch-model/verifier/). The root source tree and its npm scripts reproduce the earlier implementation. The first build uses the installed compiler. For changes to that installation, start with [the bootstrap for this revision](build/dispatch-model/bootstrap/handoff-files.mjs).

After the first build, run the staging regression checks on the native and portable engines.

```sh
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/handoff-files-child.json
```

For review, include the model edits or source patch, base revision, expected behavior, checks performed and resulting digest. Keep credentials and private workspace records outside the source tree.

See the [release decision](BOOTSTRAP.md#remaining-work-and-release-decision), [audit](docs/Prism-Console-Audit-1.51.0.md) and [development history](build/dispatch-model/PROGRESS.md). Release admission and signing happen through Prism. Historical reports and tests may refer to older build directories omitted from this checkout.

<details>
<summary>Original workspace archive inventory, 18 December 2026</summary>

The following inventory describes the original archive. This checkout includes selected inputs from it. The original checksum list applies to that archive.

- work/bundle_v151.json + work/live_*  : reconstructed live v1.51.0 (stable) kernel bundle and every served asset
- work/uor_admission_v2.v1510.rs       : full v1.51.0 admission kernel source (Kernel 7.8.0)
- work/uor_admission_v2.rs             : in-progress Kernel 7.9.0 source -- WARNING: this file is TRUNCATED at line 10683
                                         (contains a "... [truncated for diff preview]" marker); it does not compile as-is.
- work/merged.wasm / outer.wat         : last good Kernel 7.9.0 build, sha256 f196b0b56345c56fafa5a91c2ee1ac655b9e309e6469c281d224db4886a23f11
- work/patch_kernel_v1520.py           : scripted 7.8.0 -> 7.9.0 kernel edits
- work/new_*                           : generated v1.52.0 models / UI assets (index.html, manager-app.js, sw.js, brand-theme.css, JSON models)
- work/update_models_and_ui_v1520.mjs, build_and_test_v1520.mjs, prev_*.mjs : generator and verification scripts
- docs/                                : audit report and architecture notes
- SHA256SUMS                           : checksums of every file

No private keys are included (operator key stays in ~/.config/uor-agent and was not copied).
v1.52.0 has NOT been staged or submitted; live stable remains v1.51.0.

</details>
