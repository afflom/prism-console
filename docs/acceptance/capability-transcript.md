# Prove all advertised capabilities and issue the Rank 27 transcript

Resolve the pending capability transcript and the previous runtime.accepted failure. Bind the advertised protocol to observed behavior.

## Acceptance scenarios

- Enumerate all 11 checks from the exact capability and protocol definitions. Execute positive and negative cases on both engines.
- Require a one-to-one mapping between advertised capabilities, observations and transcript entries, including runtime.accepted and real hosted operations.
- Check the publisher’s Rank 27 result. Reject a missing, duplicate or invented capability, a stale kernel and a substituted transcript.

## Evidence for review

Provide the per-capability matrix, transcript digest, rule revision and the observed publisher result.

## Starting points

- [verifier/capability-vectors.mjs](../../build/dispatch-model/verifier/capability-vectors.mjs)
- [verifier/evidence-binding.mjs](../../build/dispatch-model/verifier/evidence-binding.mjs)
- [tests/capability-replay.mjs](../../build/dispatch-model/tests/capability-replay.mjs)
- [tests/protocol-attachment.mjs](../../build/dispatch-model/tests/protocol-attachment.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
