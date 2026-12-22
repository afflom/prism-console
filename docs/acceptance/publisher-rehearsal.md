# Rehearse activation, failed deployment recovery and rollback on the publisher

Prove that an operator can deploy and recover the exact verified distribution on the publisher’s isolated infrastructure.

## Acceptance scenarios

- Check staging closure for the final bundle and kernel head and activate the pinned build on the named Testnet. Keep a second version available.
- Read the active kernel, assets, directory, MCP tools and browser behavior from a clean client and cold worker. Confirm existing private revisions remain usable.
- Interrupt activation, retry safely and roll back to the exact previous release. Reconfirm both heads and preserve an auditable history.

## Evidence for review

Provide publisher receipts and independent before, after and rollback digests, including results from an interrupted attempt.

## Starting points

- [tests/rollout.mjs](../../build/dispatch-model/tests/rollout.mjs)
- [tests/testnet-manager-upgrade.mjs](../../build/dispatch-model/tests/testnet-manager-upgrade.mjs)
- [verifier/rollout.mjs](../../build/dispatch-model/verifier/rollout.mjs)
- [verifier/continuity.mjs](../../build/dispatch-model/verifier/continuity.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
