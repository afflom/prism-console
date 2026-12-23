# Verify real provider linking, unlinking and fresh login (J-32)

Bind a verified provider identity to the signed-in account using the issuer and subject obtained from the provider.

## Acceptance scenarios

- Run an actual provider round trip and recover the binding in a separate browser session. Store typed contact information separately.
- Reject cancellation, mismatched subjects, a conflicting account, replay and unproved email input. Check the server result as well as the UI.
- Unlink and verify a fresh provider login cannot use the removed binding.

## Evidence for review

Record J-32 with issuer, redacted subject comparisons and post-unlink results. Exclude tokens and personal contact data.

## Starting points

- [src/issuer.js](../../build/dispatch-model/src/issuer.js)
- [src/consent.js](../../build/dispatch-model/src/consent.js)
- [tests/oauth.mjs](../../build/dispatch-model/tests/oauth.mjs)
- [tests/persistence.mjs](../../build/dispatch-model/tests/persistence.mjs)
- [tests/onboarding.mjs](../../build/dispatch-model/tests/onboarding.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
