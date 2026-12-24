# Run the complete browser journey inventory on the proposed bytes

Expand the browser runner to the full 37-journey baseline and any approved additions. Confirm each action’s observable outcome in a clean session.

## Acceptance scenarios

- Enumerate expected IDs from the reviewed graph and reconcile the 28 previously named journeys. Track MJ-38 and J-26 through J-33 explicitly.
- Run each journey against the same proposed build. Include real provider, signed persistence and handoff outcomes when required. Record missing coverage as incomplete.
- Fail removed or substituted cases without explicit review. Preserve negative paths and test a deliberately broken postcondition.

## Evidence for review

Return machine-readable expected and observed IDs, per-step outcomes, failures, environment and exact subject digest. Link the flow and SCM proofs before final sign-off.

## Starting points

- [src/browser-probes.js](../../build/dispatch-model/src/browser-probes.js)
- [verifier/browser-probes.mjs](../../build/dispatch-model/verifier/browser-probes.mjs)
- [tests/browser.mjs](../../build/dispatch-model/tests/browser.mjs)
- [tests/replay-journeys.mjs](../../build/dispatch-model/tests/replay-journeys.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
