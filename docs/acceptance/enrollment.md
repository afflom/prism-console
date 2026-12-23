# Complete account enrollment and persisted onboarding progress (J-30)

Let a new contributor claim a handle and return to the same account. The original enrollment check confused one verified step with two.

## Acceptance scenarios

- Register a fresh account with its own key. A duplicate handle must preserve the first binding, including after a retry.
- Read progress from durable records after sign-in. A skipped step stays distinct from a verified one and connecting an assistant alone cannot finish unrelated steps.
- Exercise Finish with a click and keyboard, then reload Home and verify the account and persisted state.

## Evidence for review

Record J-30 against the hosted ledger with the key fingerprint, step outcomes and duplicate-handle result.

## Starting points

- [src/account-journey.js](../../build/dispatch-model/src/account-journey.js)
- [bootstrap/onboarding-receipts.mjs](../../build/dispatch-model/bootstrap/onboarding-receipts.mjs)
- [tests/enrollment.mjs](../../build/dispatch-model/tests/enrollment.mjs)
- [tests/onboarding-progress.mjs](../../build/dispatch-model/tests/onboarding-progress.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
