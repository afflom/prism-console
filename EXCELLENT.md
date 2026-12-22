# What Excellent contributes to Prism Console

Excellent provides a working example of how to identify a program by its inputs, select reviewed implementations and verify the emitted interfaces. Its build also illustrates the outstanding requirement for Prism Console. An agent needs to regenerate the console through the hosted MCP runtime without a workstation or an external SDK.

## What I checked

I checked the R4 delivery, native package, recovery and browser companion checksum lists against their local files. I read the generation code and matched the delivered operation names to the compiled Wasm exports. I did not rebuild Excellent, run its browser tests, or authenticate the provenance of the supplied checksum lists.

| Evidence | Finding |
| --- | --- |
| [R4 delivery](../Excellent-Prism-Delivery-2026-12-17-R4/README.md) and [ownership table](../Excellent-Prism-Delivery-2026-12-17-R4/native/ownership.csv) | The 2,704 source identities span 352 profiles. The table classifies 2,654 as identical bodies, 49 as identical interfaces and one as specialized. These categories have different evidentiary strength. |
| [Execution plan bindings](../Excellent-Prism-Delivery-2026-12-17-R4/native/optimized/roots.json) | All 52 roots map to the current operation in the ownership table. They comprise 11 native and 41 Wasm operations. All 41 Wasm names occur in both delivered Wasm modules. Web and Node modules have identical bytes. |
| [UORust recovery](../Excellent-Prism-Delivery-2026-12-17-R4/recovery/README.md) | Reproducing historical inputs and artifacts does not itself authorize substituting a rebuilt projector. The native release builds from the transferred model and execution plan with SDK tools. |
| [uor-x intake](../Excellent-Prism-Handoff/local-run/uor-x-intake/workspace-summary.json) | This particular intake embedded 1,672 definitions. The rest include 980 without a primary MIR binding, 51 routed to another intake and one unmatched definition. The 2,704 total belongs to the wider portfolio. |
| [Later κ branch](../Excellent-Prism-Handoff/local-run/contract-review-2026-12-07/excellent-kappa/prism/KAPPA.md) and [synthesizer](../Excellent-Prism-Handoff/local-run/contract-review-2026-12-07/excellent-kappa/prism/model/synthesize.py) | The module identity includes the renderer, layout, original file, selected operations and spacing. Reuse requires a matching unit, member list and output digest. The branch reports three generated Rust modules. The R4 assembly has a different scope. |
| [Browser companion](../Excellent-Prism-Browser-2026-12-17/README.md) | The recorded cases exercise a local Wasm test build. They do not show that prism.uor.foundation/mcp can rebuild an application. |

## Follow-up in v109

The [generator migration](build/generation-v109-dev/GENERATION.md) replaced the v108 orchestration boundary with five declarative services and one title grammar. The [updated dependency report](build/generation-v109-dev/ROOTS.md) identifies seven lower-level calls. The earlier Rust intake below describes v108 and has not been relabeled as evidence about v109.

## Applied to Prism Console

The development [action verifier](build/actions-v108-dev/verifier/actions.mjs) resolves the 625 services against the 55 action definitions, their selected variants, specialized bindings, signatures and actual Wasm bodies. It checks the action layout before independent compilation. The [negative tests](build/actions-v108-dev/tests/actions.mjs) exercise altered call targets, changed state cells, missing variants, changed input templates and incompatible adapters.

The [entry point report](build/actions-v108-dev/ROOTS.md) traces 17 exports. Only `edge_step` reaches inherited compiler code. There is one direct transition from generated code into that compiler, from `compiler.continue` to `workspace.generate`. The compiler still has 55 reachable and two unreachable inherited definitions. Static analysis of the Wasm module cannot certify the separate JavaScript drivers.

The next useful unit of work is to replace the behavior below that boundary, starting with the interpreter and assembly stages. The two unreachable functions can be addressed separately. Keep the independent reconstruction and behavioral checks for each affected exported path. Runtime reuse would also have to bind the data segments, imports, memory layout and dependency closure. The binding register alone does not enable a cache or authorize a release.

## Direct trial on Prism Console

I used Excellent’s `uorx-mir` frontend from [uor-x revision 91f5763](https://github.com/afflom/uor-x/tree/91f5763624b38ca8db71620891bbc5bd89f20826/rust/frontend) and its LexLean binary. The [capture procedure](build/actions-v108-dev/build/intake/embedded.py) uses Rust 1.97.1 and Prism’s actual 32-bit Wasm target, panic and optimization settings. This differs from the host defaults used for a Cargo package. The captured bootstrap module matched the compiler from the normal seed build byte for byte. The installed service has no dependency on these development tools.

Two local captures produced byte-identical JSON for the body, case, fixture, library and vector inventories. The [second capture](build/actions-v108-dev/build/intake/intake.json) records the tool identities and 390 output file digests. The [archived definitions and fixtures](build/actions-v108-dev/build/intake/compiler-intake.tar.gz) were read back and checked against every digest by the [reconciliation script](build/actions-v108-dev/build/intake/reconcile.py).

The [mapping](build/actions-v108-dev/build/intake/compiler-map.json) matches all 380 MIR dump files by module and path, resolving shortened names only when unique. The frontend emitted 383 definitions, including three closure adapters. Its own census counts 190 bodies under a narrower rule that excludes some kinds of records. These are different denominators. The generated fixtures contain 807 cases. The scalar vector generator covered 257 definitions and listed 126 skips. The case count includes entries with empty arguments. These cases have not established equivalence.

The [ownership join](build/actions-v108-dev/build/intake/compiler-owners.json) relates the 57 inherited Wasm functions to those definitions. It uses demangled symbols and source locations, including the type declared on each Rust implementation line. It does not assign a source definition to an unmatched optimized helper.

| Finding | Count |
| --- | ---: |
| Inherited Wasm functions matched to a named MIR definition | 45 of 57 |
| Inherited function body bytes represented by those matches | 99,761 of 102,907 |
| Matched functions with generated scalar vectors | 12 of 45 |
| Matched functions requiring other input fixtures | 33 of 45 |
| Unmatched library and compiler helpers | 12 |

For the next implementation, use the typed definitions to identify state, input and output contracts. Start with the generated-to-inherited call at `workspace.generate`. It has 40 bound dependencies. The main interpreter, `Compiler::expand`, takes a mutable compiler and a scope. Its inputs need a real compiler fixture. Treat every external binding explicitly, exercise both implementations on the same state and compare outputs, memory writes and failures. The local frontend can assist development. The final generation and execution path must run through Prism with no Rust checkout, local SDK or machine-specific file lookup.
