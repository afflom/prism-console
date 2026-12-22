# Connect and revoke a contributor’s agent through hosted MCP (J-33)

Let a contributor use an independent client at https://prism.uor.foundation/mcp without lending the agent their human signing key.

## Acceptance scenarios

- Discover the published tools, authorize a delegated identity and verify the account, agent and effective resource scopes through who_am_i.
- Use the agent for an allowed edit and observe denial for an unrelated workspace and an undelegated administrative operation.
- Revoke the delegation and verify denial after reconnecting. Confirm the account can still manage its own work.

## Evidence for review

Provide J-33 results from a real client, including redacted discovery, allowed action, scope denial and fresh-session revocation.

## Starting points

- [src/delegation-journey.js](../../build/dispatch-model/src/delegation-journey.js)
- [tests/profile.mjs](../../build/dispatch-model/tests/profile.mjs)
- [tests/grants.mjs](../../build/dispatch-model/tests/grants.mjs)
- [tests/machine.mjs](../../build/dispatch-model/tests/machine.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
