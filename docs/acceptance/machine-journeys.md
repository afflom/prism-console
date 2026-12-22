# Replay the full machine journey inventory through fresh MCP sessions

Replace aggregate journey counts with per-journey execution evidence for the 49 machine journeys and reviewed additions.

## Acceptance scenarios

- Derive the expected inventory and exercise tools, resources, prompts, authorization and effects through the published protocol.
- Record individual IDs even when multiple journeys share one runner. Compare browser and MCP outcomes for shared actions and replay on native and portable engines.
- Reject unreviewed removals, omissions, stale responses, duplicate observations and a deliberately altered effect.

## Evidence for review

Provide expected and observed inventories, subject and engine identifiers, negative cases and an explicit record of any reviewed changes.

## Starting points

- [tests/machine.mjs](../../build/dispatch-model/tests/machine.mjs)
- [tests/graphql-runner.mjs](../../build/dispatch-model/tests/graphql-runner.mjs)
- [tests/replay-journeys.mjs](../../build/dispatch-model/tests/replay-journeys.mjs)
- [verifier/observations.mjs](../../build/dispatch-model/verifier/observations.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
