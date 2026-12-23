# Enforce complete, ordered release inventories in Prism admission

Prism must enforce release integrity even when a client omits the independent comparison. The release handoff rehearsal found two invalid kernel heads that were staged and two incomplete or stale inventories that reached signing. One incomplete inventory also passed closure verification.

## Acceptance scenarios

- At kernel-head staging, reject a missing final bundle part and two exchanged parts. Verify the ordered references against the bundle for the reviewed revision.
- Refuse a release that substitutes an interface part from the installed revision or supplies only one of nine controller parts. Neither case may become ready to sign or pass the release closure check. Preserve resumable uploads while they are incomplete.
- Repeat the four cases through the service on both engines. Show that each refusal leaves existing staged data and the active release unchanged. Include a matching inventory control and preserve independent evidence checks.

## Evidence for review

Record the reviewed bundle digest, expected and observed part counts, refusal reasons, write counts and active revision before and after each case on an isolated ledger. Distinguish inventory validation from the overall release verdict. A valid inventory can still fail unrelated admission rules.

## Starting points

- [Admission parity](admission-parity.md)
- [Release review model](../../build/dispatch-model/models/release-review.json)
- [Admission parity checks](../../build/dispatch-model/tests/admission-parity.mjs)
- [Release artifact checks](../../build/dispatch-model/tests/release-artifact-review.mjs)
