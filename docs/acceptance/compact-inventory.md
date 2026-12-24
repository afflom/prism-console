# Admit full-size Prism releases through a compact staged inventory

A real distribution exceeds the service payload limit when every release record is inline. The full inventory for one 396-record rehearsal occupied 437,459 bytes. The compact document occupied 33,190 bytes and the signed envelope 21,563 bytes. The service must recover and check all records while the proposal stays small.

## Acceptance scenarios

- Stage a complete generated distribution and kernel head, then submit its compact inventory through the Prism service on an isolated ledger. The valid full-size control must reach the signing queue within the existing submission and envelope limits.
- Resolve the ordered receipts through the service, verify the signed inventory and preserve the complete release commitment through queue readback and countersignature closure. Compare the reconstructed records and digest with the independent release verifier.
- On both engines, reject a missing, repeated, reordered or substituted receipt, an altered inventory document and an inconsistent inline record. Preserve the staged data and active release on refusal, and retain the existing staging and resumption checks.

## Evidence for review

Record the build digest, receipt count, document and signed envelope lengths, service verdict, queue readback and independent digest comparison. Include refusal outcomes and write counts. Use disposable credentials. Keep the first upgrade’s installed 7.8 issuer separate from the 7.9 candidate service. The first upgrade and stable promotion remain in the release task.

## Starting points

- [Existing staging checks](staging-inventory.md)
- [Service model integration](../../build/dispatch-model/bootstrap/staging-inventory.mjs)
- [Service tests](../../build/dispatch-model/tests/staging-inventory.mjs)
