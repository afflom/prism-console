# Bootstrap a recoverable publisher Testnet from the live 1.51.0 installation

Establish the first publisher-backed execution environment for development. The live graph battery cannot provision a versioned runtime on its own.

## Acceptance scenarios

- Identify the authorized publisher installation path, pin the live parent, archive the prior release and provision an isolated deployment slot with directory and durable storage bindings.
- Load the reviewed minimum runtime and its self-contained compiler inputs through the governed bootstrap. Check the graphical editor, MCP discovery, rebuild_workspace, revision operations and Testnet selection on a fresh worker.
- Exercise interrupted installation and recovery of the original release. Verify no dependency on a local installer or external source host for subsequent generations.

## Evidence for review

Provide the publisher environment identity, actual installation receipts and cold runtime observations. Distinguish initial Testnet provisioning from final stable promotion.

## Starting points

- [bootstrap/release-install.mjs](../../build/dispatch-model/bootstrap/release-install.mjs)
- [verifier/rollout.mjs](../../build/dispatch-model/verifier/rollout.mjs)
- [verifier/workspace-read.mjs](../../build/dispatch-model/verifier/workspace-read.mjs)
- [tests/rollout.mjs](../../build/dispatch-model/tests/rollout.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
