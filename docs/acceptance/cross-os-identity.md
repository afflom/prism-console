# Resolve and verify two independent OS identity projections

Replace any success derived from copying a subject between projections with independent signed resolutions for the same namespace.

## Acceptance scenarios

- Query both actual endpoints, bind their returned subjects and keys to the namespace, and check current directory authority for each.
- Test missing peer, inconsistent namespace, mismatched key, expiry and revocation after a prior success.
- Compare browser and MCP verdicts and verify an unavailable peer produces an explicit incomplete result.

## Evidence for review

Provide endpoint identities, redacted signed response digests, authority revision and the outcome matrix.

## Starting points

- [src/interop.js](../../build/dispatch-model/src/interop.js)
- [verifier/interop.mjs](../../build/dispatch-model/verifier/interop.mjs)
- [tests/identity-peers.mjs](../../build/dispatch-model/tests/identity-peers.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
