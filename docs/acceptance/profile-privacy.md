# Publish a profile and verify field visibility across accounts (J-31)

Let a member publish a profile and control what another member or anonymous reader can discover.

## Acceptance scenarios

- Edit a mix of visible and private fields, sign the change and recover it from a clean session.
- Compare owner, unrelated account and anonymous projections through the browser and MCP. Check snapshots and discovery responses too.
- Change visibility and verify the new decision after refresh. A failed update must preserve the prior committed profile.

## Evidence for review

Attach a redacted field-by-reader comparison and J-31 results for success, denial and recovery.

## Starting points

- [src/account-journey.js](../../build/dispatch-model/src/account-journey.js)
- [tests/profile.mjs](../../build/dispatch-model/tests/profile.mjs)
- [tests/isolation.mjs](../../build/dispatch-model/tests/isolation.mjs)
- [tests/account-readback.mjs](../../build/dispatch-model/tests/account-readback.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
