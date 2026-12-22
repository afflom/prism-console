# Generate edge routing and request decisions from the same models as MCP

Separate application routing, authentication policy and response selection from network and storage adapters.

## Acceptance scenarios

- Inventory edge decisions against the approved host interface, including nested callbacks, error responses and resource scope.
- Change a route and its response policy through a model revision and observe the same decision through HTTP and MCP.
- Prove malformed and unauthorized requests fail before effects. Compare a regenerated edge adapter with the independent derivation.

## Evidence for review

Show the routing change, corresponding transport traces and remaining generic driver responsibilities.

## Starting points

- [src/adapter_inputs.rs](../../build/dispatch-model/src/adapter_inputs.rs)
- [bootstrap/driver-instructions.mjs](../../build/dispatch-model/bootstrap/driver-instructions.mjs)
- [verifier/gateway.mjs](../../build/dispatch-model/verifier/gateway.mjs)
- [verifier/response-routes.mjs](../../build/dispatch-model/verifier/response-routes.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
