# Stage the complete browser-built bundle and kernel head from MCP (J-29)

Finish the web-only agent handoff beyond private file recovery. Stage the exact edited kernel and distribution on a publisher-backed Testnet.

## Acceptance scenarios

- Upload multi-part UI and model files through MCP using at most 38,500 raw bytes per part. Handle Unicode boundaries, slow indexing, resumption and duplicate retries.
- Recover the complete manifest after reload. Rebuild UORC bytes and the kernel head from the reviewed revision with no workstation inputs or substitution of stable Wasm.
- Compare staged bytes, tags, receipts, signatures and closure to the independent build. Refuse altered, missing, unordered or stale parts and incomplete evidence before submission.

## Evidence for review

Provide J-29 over the supported size range with stored and staged byte counts, immutable receipts and a cold readback. Demonstrate graph-only submission cannot act as deployment.

## Starting points

- [bootstrap/handoff-files.mjs](../../build/dispatch-model/bootstrap/handoff-files.mjs)
- [src/chunks.js](../../build/dispatch-model/src/chunks.js)
- [src/handoff.rs](../../build/dispatch-model/src/handoff.rs)
- [tests/handoff.mjs](../../build/dispatch-model/tests/handoff.mjs)
- [verifier/staging.mjs](../../build/dispatch-model/verifier/staging.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
