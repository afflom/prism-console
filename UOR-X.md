# What Prism can reuse from uor-x

The [uor-x facets](https://github.com/afflom/uor-x/blob/91f5763624b38ca8db71620891bbc5bd89f20826/facets/README.md) connect a shared program model to several outputs, including a coverage report ordered by the number of definitions that depend on each construct. The [upstream completion register](https://github.com/afflom/uor-x/blob/HEAD/docs/completeness.md) lists unfinished work on Prism packaging, compiled outputs and verification. This build adopts the coverage method. It adds no dependency on a local uor-x checkout or executable.

## Excellent and development snapshot 108

The [Excellent review](EXCELLENT.md) traces the application from registered source identities to selected implementations and compiled exports. The [Prism entry point report](build/actions-v108-dev/ROOTS.md) applies that approach to the 55 action types. Of 17 Wasm exports, only `edge_step` reaches inherited code through `compiler.continue`. The compiler, specialized generators and JavaScript libraries still require work. This snapshot is under development. The last focused review below remains distinct from it.

## Development snapshot 107

Both engines [rebuilt all 42 assets](build/expressions-v107-dev/build/diagnostics/status.json) from the candidate source and runtime library. This development result applies to bundle `bfa112a327d84be39d308ba614d99f3158b1a03e0fa9ae375f45d2a3437c5683`. The [live parent](build/expressions-v107-dev/build/parent-observation.json) was still v1.51.0 at the last check.

| Metric | Build 106 | Build 107 |
| --- | ---: | ---: |
| Expression operators in the model catalog | 33 of 99 | [99 of 99](build/expressions-v107-dev/OPERATIONS.md) |
| Kernel definitions with inherited code | 58 of 777 | [55 of 774](build/expressions-v107-dev/build/intake/remaining.json) |
| Inherited Wasm instructions | 62,795 | 50,760 |
| Model-generated driver definitions | 119 | [120](build/expressions-v107-dev/DRIVER-MODEL.md) |
| Mixed or library JavaScript functions | 716 | [716](build/expressions-v107-dev/build/intake/driver-frontier.json) |

The new [grammar check](build/expressions-v107-dev/verifier/expressions.mjs) independently checks the shape of 2,942 nodes. [Negative cases](build/expressions-v107-dev/build/expressions-report.json) exercise extra arguments, invalid tags, malformed branches, invalid indices and other faults. The independent printer reproduced the kernel, and the direct suite exercised 10,705 cases across 625 services. None of those checks establishes high-level generation of the remaining interpreter.

### How build 107 informed the next change

The [action inventory](build/expressions-v107-dev/OPERATIONS.md) groups the 625 services by 55 actions. The action compiler accounts for 11,761 inherited instructions, or 23.2% of the remaining kernel work by instruction count. Counting affected services alone would give disproportionate weight to simple cases. The 378 `return` services use the default expression path, and 57 of 58 `test` services add a conversion. The remaining test dispatches a separate word recognizer. The 43 `result` services use a helper that also handles insertion, publication and text output.

Prioritize shared rules for action validation, state changes, continuations and output conversion. Compare the generated bodies against the last tested candidate and run the relevant vectors for each family. Measure the inherited instructions removed across the whole dependency group. Keep independent release evidence tied to one candidate digest.

## Release boundary

The [independent inspection](build/expressions-v107-dev/build/independent-report.json) identifies pending standards and capability evidence, independent journey observations, publisher directory binding, activation and rollback. The development runs use fixtures. Publisher Testnet, real provider identity, durable ledger recovery and the independent approval path must still be exercised. A local test pass cannot establish any of those outcomes. The [completed review history](PROJECT-STATUS.md) records the scope and digest for each earlier review.
