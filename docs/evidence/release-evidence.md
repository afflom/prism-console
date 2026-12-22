# Release evidence integration

The [diagnostic](release-evidence.json) covers the independently rebuilt 1.52.0 contributor child, with no publisher writes. The two pending JSON strings occupy 414 escaped bytes. Replacing just those strings allows 29,893 escaped bytes total at the 8,388,607 byte ceiling. No final digest or signature is available.

From build/dispatch-model with locked dependencies, Playwright Chromium, the contributor build and Node 22.23.2, run

```sh
node tests/factor-probes.mjs --workspace build/handoff-files-seed.json build/handoff-files-child.json --edits models/witness-catalog-authority.json --edits models/handoff-release-files.json issuer navigation onboarding transactions
node tests/capability-transcript-review.mjs
node tests/release-evidence.mjs --diagnostic
```

The four probes passed with system Chromium. The GraphQL submit check verified twelve signed telemetry refusals with zero fixture writes. Ten separate local DSSE checks exercise the review boundary with a disposable maintainer. Neither is a hosted signed release submission. Both local engines caught 52 planted defects. Standards reported 0/36 with the pending documents. Target rules refused 28, 30 and 32. Rank 27 passed.

For full measurement repeat the first command with only factor-observe as the suite and omit --diagnostic on the second command. The catalog requires wasm-tools 1.258.0 SHA-256 ea93fb629a38fa65d7ee6e288dcdd550f6692c7ecfb5b245cce99e8942ebee02. Upstream Linux x86_64 GNU and musl binaries differed. The independent standards report remains outstanding.

Use rebuildReviewSubject with independent parent and edits. Supply releaseBinding with the trusted publisher directory, maintainer identity, public key and independently replayed capabilityReport. Pass that binding to statementFor before requesting the reviewer signature. verifySubmission requires the same independent context, trust and exact files. It compares the full final serialization, checks both document references and reproduces the standards witness. The optional compact form retains every verification row and binds the recomputed dependency proof by digest. Neither projection has been admitted here. Check final admission and hosted receipts separately before proposing any release.

Replayed #33 against this exact child. The independently regenerated transcript matches the checked-in document and accounts for 8,592 escaped bytes. It leaves 21,301 for the standards witness. All 35 advertised capabilities were inventoried, 21 mutations rejected and 11 checks exercised on both engines. The transcript accurately reports runtime.accepted as false. A disposable signed review submission with that transcript failed despite success telemetry. The signature now covers the independent capability report digest as well.
