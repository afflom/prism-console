# Run two named Testnets and replace an obsolete instance from Prism

Give each owner a graphical and MCP manager for independently selectable publisher-backed Testnets.

## Acceptance scenarios

- Provision two names from different immutable revisions. Start each and inspect the actual running kernel, model and assets.
- Upgrade one while the other continues serving its prior version. Reconnect in a new session, select each version and roll back the upgraded instance.
- Stop and retire one instance, reject further commands on its retired head and provision a replacement. Verify the other instance remains available.

## Evidence for review

Provide the two instance histories, named selections and live artifact comparisons from both interfaces on a publisher-backed ledger.

## Starting points

- [bootstrap/testnet-lifecycle.mjs](../../build/dispatch-model/bootstrap/testnet-lifecycle.mjs)
- [bootstrap/testnet-console.mjs](../../build/dispatch-model/bootstrap/testnet-console.mjs)
- [tests/testnet-lifecycle.mjs](../../build/dispatch-model/tests/testnet-lifecycle.mjs)
- [tests/testnet-manager-upgrade.mjs](../../build/dispatch-model/tests/testnet-manager-upgrade.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
