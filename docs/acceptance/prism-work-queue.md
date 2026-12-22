# Manage the team’s work, review and handoff inside Prism

Move the active backlog and contributor workflow into the Foundation’s workspace. Make it discoverable from both the graphical interface and MCP.

## Acceptance scenarios

- Model work items with stable Prism identities, scope, dependencies, responsible member or agent, acceptance conditions, changes, decisions, evidence and state.
- Have two members discover, claim, edit, review, return and finish a task. Handle concurrent claims, reassignment, abandoned work and a fresh agent session.
- Reconcile outstanding work and accepted decisions with the team’s records. Preserve provenance without embedding external repository identifiers, credentials or required callbacks in the runtime.

## Evidence for review

Demonstrate one complete cross-account task and link the in-Prism inventory, reconciled counts and evidence for resumption.

## Starting points

- [src/workflow.js](../../build/dispatch-model/src/workflow.js)
- [src/queue.js](../../build/dispatch-model/src/queue.js)
- [verifier/flow-engine.mjs](../../build/dispatch-model/verifier/flow-engine.mjs)
- [tests/flow-journey.mjs](../../build/dispatch-model/tests/flow-journey.mjs)
- [tests/queue.mjs](../../build/dispatch-model/tests/queue.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
