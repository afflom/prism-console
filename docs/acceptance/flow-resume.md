# Resume sealed agent workflows across HTTP and MCP (MJ-38)

Recover a partially executed flow from its private revision after the short-lived cache and original process are gone.

## Acceptance scenarios

- Run the same GraphQL request from the browser and MCP and compare typed results and authority.
- Advance a private flow, wait beyond the three-second cache window, reopen on a cold worker and resume from the sealed state.
- Reject altered checkpoints, another owner and an obsolete head. Retry an acknowledged effect and prove it executes once.

## Evidence for review

Publish the MJ-38 sequence, redacted checkpoint identifiers and effect counts from both transports.

## Starting points

- [src/workflow.js](../../build/dispatch-model/src/workflow.js)
- [tests/flow-journey.mjs](../../build/dispatch-model/tests/flow-journey.mjs)
- [tests/flow-engine.mjs](../../build/dispatch-model/tests/flow-engine.mjs)
- [tests/graphql-runtime.mjs](../../build/dispatch-model/tests/graphql-runtime.mjs)
- [verifier/private-flow.mjs](../../build/dispatch-model/verifier/private-flow.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
