# Derive one complete Testnet verdict for UI, SCM and telemetry

Calculate a verdict from the expected case inventory and actual results. A green notification must have matching evidence.

## Acceptance scenarios

- Report suite revision and case IDs for qualification, hosted and development runs. Reconcile the historical 29, 44 and 52 defect populations.
- Reject missing, duplicate, skipped, unexpected, stale, failed or unobserved cases. Require an admissible user change and zero contradictions.
- Feed the identical verdict to browser, MCP, SCM and telemetry. Supply misleading telemetry alongside a failing result and confirm every consumer refuses it.

## Evidence for review

Include inventory diffs, deliberate omissions and a comparison of all consumer verdicts for the same candidate.

## Starting points

- [bootstrap/testnet-result-model.mjs](../../build/dispatch-model/bootstrap/testnet-result-model.mjs)
- [verifier/battery.mjs](../../build/dispatch-model/verifier/battery.mjs)
- [tests/runner-integrity.mjs](../../build/dispatch-model/tests/runner-integrity.mjs)
- [tests/testnet-result-model.mjs](../../build/dispatch-model/tests/testnet-result-model.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
