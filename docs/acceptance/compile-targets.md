# Compile the selected graph and verify every executable artifact role

Close the audit’s false Compile success. Build both targets from the selected graph and exercise the returned artifacts.

## Acceptance scenarios

- Validate the source model before translating specification and facets. Compile a changed transition and run it on both engines.
- Rebuild kernel, machine component, manager, edge adapter and served assets from declared inputs. Verify model, manifest, telemetry, parent, rule and byte digests against receipts.
- Reject missing output, stale live Wasm, ambiguous transitions, wrong media and a fetch-only handler in the manager role. Exercise the rendered controls.

## Evidence for review

Show independent byte comparisons, execution results and the trace linking the two model identities reported by the audit.

## Starting points

- [src/console-compiler.js](../../build/dispatch-model/src/console-compiler.js)
- [src/assemble.rs](../../build/dispatch-model/src/assemble.rs)
- [tests/app-compiler-transitions.mjs](../../build/dispatch-model/tests/app-compiler-transitions.mjs)
- [verifier/component.mjs](../../build/dispatch-model/verifier/component.mjs)
- [verifier/artifacts.mjs](../../build/dispatch-model/verifier/artifacts.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
