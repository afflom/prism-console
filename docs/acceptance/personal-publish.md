# Publish private personal Prisms without modifying the system workspace (J-27)

Exercise owner-scoped SCM publication from a durable personal draft to the enrolled member’s namespace.

## Acceptance scenarios

- Save a model over MCP, recover it in the browser, confirm private visibility by default and sign it with the owner’s key.
- Read through a fresh process, decrypt as the owner, resolve and compile the published model. Confirm the system workspace revision is unchanged.
- Reject an unrelated account, wrong draft key and wrong publication target. Verify retries preserve one personal commit.

## Evidence for review

Record J-27 with personal and system revision comparisons, publication receipt and denial results.

## Starting points

- [src/personal-journey.js](../../build/dispatch-model/src/personal-journey.js)
- [tests/personal.mjs](../../build/dispatch-model/tests/personal.mjs)
- [tests/personal-readback.mjs](../../build/dispatch-model/tests/personal-readback.mjs)
- [verifier/namespace.mjs](../../build/dispatch-model/verifier/namespace.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
