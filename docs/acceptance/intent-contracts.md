# Bind every built-in action to an observable intent contract

Derive intent coverage from the complete built-in registry, including User, Compiler and Testnet. The audit found six purpose descriptions for nine apps.

## Acceptance scenarios

- Give each action a declared input, precondition, effect, expected state or output, and failure behavior. Bind its graphical and machine controls.
- Invoke actual operations and compare the observed effects with their declared postconditions.
- Remove a binding and substitute an incorrect effect. The owning journey must identify the precise action that failed.

## Evidence for review

Export the built-in and action inventory with a passing and intentionally failing observation for each contract family.

## Starting points

- [src/journey-runtime.js](../../build/dispatch-model/src/journey-runtime.js)
- [src/action-runtime.js](../../build/dispatch-model/src/action-runtime.js)
- [verifier/interactions.mjs](../../build/dispatch-model/verifier/interactions.mjs)
- [tests/journey-runtime.mjs](../../build/dispatch-model/tests/journey-runtime.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
