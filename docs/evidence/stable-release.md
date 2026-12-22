# Stable proposal review

**Draft remains blocked.** The public graph-only review draft cannot install a kernel. No new proposal, approval, promotion or deployment was sent to the publisher.

Run the contributor build and then run `node tests/stable-release.mjs` in build/dispatch-model. For a child in another checkout pass its absolute path as the first argument.

The test independently partitioned 197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd into 176 asset parts and 220 distribution parts. It called the candidate kernel's prepareKernelHead through execute_graphql and verified that head and all 396 part signatures with disposable keys. Synthetic receipt identifiers have no publisher authority. The verifier rejected the graph-only draft, missing parts, stale parent and absent signed review.

A separate signed queue fixture covered candidate, approval and promotion subject reconstruction. It refused self-approval, repeated votes and one vote under a two-vote policy. The installed single-vote policy and two distinct test votes passed their respective cases. Two fixture readbacks matched all 42 assets. A changed index byte failed.

For a real review, supply prepareStable with the original bytes of the verified final distribution, trusted directory, fresh stable state, prior release bytes, approved operations, independent #34 verification and #37 rehearsal results and the publisher receipt envelopes. Use the returned request only after checking those records in their authenticated sessions. Re-read the parent and approval policy immediately before the authorized signer proceeds. Verify the SCM readback with reviewQueue. A verified promotion statement still requires independent fresh browser and MCP observations through compareStable. Retain the previous signed inventory and rollback distribution with the #37 operator. No live recovery reference is available here.

The #30 integration records predicateSha256 over each complete canonical staged predicate, including the head. A re-signed head for a different distribution failed, as did an altered predicate digest in the proposed inventory.

The integrated #37 check reconstructs the archived 1.51.0 parent (SHA-256 4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01). It executes an interrupted local activation, retries, rolls back and compares the restored file byte for byte. Changing the interruption status in the audit history is rejected.
