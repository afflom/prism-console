# Protect Testnet selection, builds and runs against stale or competing writes

Keep command receipts scoped to the account and instance and preserve one authoritative head when the ledger index lags.

## Acceptance scenarios

- Race two writers against the same revision. Prove the stale operation fails and a retry can recover by immutable receipt.
- Delay one name’s index while using another. Reject forged owners, missing fields and cross-account references in browser and MCP.
- Change the running selection during a build and a run. Reconfirm the selected head and returned bytes before accepting either result.

## Evidence for review

Show the ledger ordering, read-after-write behavior, rejected results and clean recovery after reconnecting.

## Starting points

- [bootstrap/testnet-cursors.mjs](../../build/dispatch-model/bootstrap/testnet-cursors.mjs)
- [bootstrap/testnet-selection.mjs](../../build/dispatch-model/bootstrap/testnet-selection.mjs)
- [tests/testnet-build-review.mjs](../../build/dispatch-model/tests/testnet-build-review.mjs)
- [tests/testnet-registry.mjs](../../build/dispatch-model/tests/testnet-registry.mjs)
- [verifier/testnet-review.mjs](../../build/dispatch-model/verifier/testnet-review.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
