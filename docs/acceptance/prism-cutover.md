# Move project administration and day-to-day operations to Prism

Complete the contributor and maintainer migration. The Foundation’s Prism workspace becomes the source of record and the external repository becomes a non-authoritative mirror.

## Acceptance scenarios

- Reconcile member access, agent grants, active work, code and models, documentation, release history, operational ownership and recovery procedures in Prism.
- Have a second maintainer administer membership and complete a normal change through build, Testnet, review and release operations with the external forge unavailable. Rehearse recovery and transfer of operational responsibility.
- Verify served assets, manifests, workflows and runtime have no dependency on the mirror. Confirm one-way publication of approved public content preserves provenance and excludes private data. Announce the cutover through the approved team process.

## Evidence for review

Record the in-Prism project identifiers, two-maintainer rehearsal, inventory reconciliation, recovery and mirror comparison before retiring external coordination.

## Starting points

- [src/workflow.js](../../build/dispatch-model/src/workflow.js)
- [src/directory.js](../../build/dispatch-model/src/directory.js)
- [src/queue.js](../../build/dispatch-model/src/queue.js)
- [verifier/continuity.mjs](../../build/dispatch-model/verifier/continuity.mjs)
- [tests/testnet-manager-upgrade.mjs](../../build/dispatch-model/tests/testnet-manager-upgrade.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
