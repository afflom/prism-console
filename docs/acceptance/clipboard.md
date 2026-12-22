# Report the observed outcome of every copy action

Generate clipboard feedback from the completed write so a denied operation cannot report success.

## Acceptance scenarios

- Inventory copy controls and route them through the shared action contract. Await completion before success feedback.
- Exercise allowed, pending, rejected and unavailable clipboard APIs with pointer and keyboard. Offer selectable text for manual copying where permitted.
- Verify the displayed outcome and actual copied value agree. A late result from an earlier selection must not replace current feedback.

## Evidence for review

Record a browser test for each outcome and show that pending and failed writes never display success.

## Starting points

- [src/action-runtime.js](../../build/dispatch-model/src/action-runtime.js)
- [src/browser-probes.js](../../build/dispatch-model/src/browser-probes.js)
- [verifier/browser-probes.mjs](../../build/dispatch-model/verifier/browser-probes.mjs)
- [tests/browser.mjs](../../build/dispatch-model/tests/browser.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
