# Generate a catalog-bound standards witness for the exact candidate

Resolve both standards diagnostics and the publisher’s Rank 25 failure using observations for the proposed distribution.

## Acceptance scenarios

- Run all 36 standards profiles and their negative controls on native and portable engines. Require the exact catalog inventory and authority.
- Generate uor.standards-conformance-witness.v1 with the candidate catalogKappa, kernel digest, rules, results and verified counts. Prove the dependency closure for any reused observation.
- Reject the pending placeholder, a relabeled historical witness, stale catalog, one-byte changes, duplicate rows and incomplete coverage. Replay with the publisher.

## Evidence for review

Attach the profile-by-engine matrix, witness digest and publisher Rank 25 result for the candidate.

## Starting points

- [verifier/standards.mjs](../../build/dispatch-model/verifier/standards.mjs)
- [verifier/standards-coverage.mjs](../../build/dispatch-model/verifier/standards-coverage.mjs)
- [verifier/evidence-binding.mjs](../../build/dispatch-model/verifier/evidence-binding.mjs)
- [tests/standards-replay.mjs](../../build/dispatch-model/tests/standards-replay.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
