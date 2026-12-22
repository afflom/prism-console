# Submit the artifact-backed release for signature and verify stable activation

Replace the graph-only 1.52.0 review draft with a proposal that actually installs the independently verified distribution. Recheck the parent and intended version when preparing it.

## Acceptance scenarios

- Confirm the signed staging inventory, kernel head, evidence and parent match the rehearsed release. Reject a graph-only candidate, a stale parent and missing receipts.
- Submit through Prism SCM for maintainer review and signing. Read the candidate back and enforce the applicable distinct approvals before authorized promotion.
- After approval and activation, verify stable independently from fresh browser and MCP sessions. Compare the live version, revision, kernel and served bytes and retain an executable rollback reference.

## Evidence for review

Link the candidate, approval records, promotion receipt, stable readback and recovery reference. Merging this task does not authorize a signature or deployment.

## Starting points

- [build/prism-1.52.0-scm-review.json](../../build/dispatch-model/build/prism-1.52.0-scm-review.json)
- [src/release.js](../../build/dispatch-model/src/release.js)
- [verifier/release-artifact.mjs](../../build/dispatch-model/verifier/release-artifact.mjs)
- [verifier/release-statements.mjs](../../build/dispatch-model/verifier/release-statements.mjs)
- [tests/proposal-review.mjs](../../build/dispatch-model/tests/proposal-review.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
