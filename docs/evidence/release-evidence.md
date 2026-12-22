# Release evidence integration

The [measurement](release-evidence.json) covers the independently rebuilt 1.52.0 contributor child, with no publisher writes. The two pending JSON strings occupy 414 escaped bytes. Replacing just those strings allows 29,893 escaped bytes total at the 8,388,607 byte ceiling. No publisher signature is available.

From build/dispatch-model with locked dependencies, Playwright Chromium, the contributor build and Node 22.23.2, run

```sh
node tests/factor-probes.mjs --workspace build/handoff-files-seed.json build/handoff-files-child.json --edits models/witness-catalog-authority.json --edits models/handoff-release-files.json issuer navigation onboarding transactions factor-observe
node tests/capability-transcript-review.mjs
node tests/release-evidence.mjs
```

The independent standards run needs wasm-tools 1.258.0 with SHA-256 `ea93fb629a38fa65d7ee6e288dcdd550f6692c7ecfb5b245cce99e8942ebee02`. Both engines passed 36 profiles and 79 negative cases with no unverified profiles. The GraphQL submit check verified twelve signed telemetry refusals with zero fixture writes. Ten local DSSE checks exercise the review boundary with a disposable maintainer. Both local engines caught 52 planted defects. The original child still has pending documents and fails ranks 28, 30 and 32. Rank 27 passed.

## Reproducing the measurement

The full witness takes 27,819 escaped bytes. With the transcript it exceeds the budget by 6,518 bytes. Its compact projection takes 20,943 bytes, leaving **358 bytes** after the 8,592-byte transcript. These figures apply only to the measured child. Regenerate both reports and measure again for any new image.

The [recorded report](standards-report.json) fixes one observation for a byte-for-byte regression. The [earlier standards witness](../standards-witness-v1.md) came from another run. Disposable signatures and each SLSA invocation ID enter the records digest and therefore the full witness digest. The default test checks the current run against its own issuer, passkey, provenance and signed stage inputs, verifies both engine digests and requires the same dependency closure aggregate and byte-identical projection as the recorded run.

For a sizing replay, omit `factor-observe` from the first command and add `--recorded-standards` to the last. This checks the pinned report and witness digests while still requiring the local gates and capability run. Use `--diagnostic` to skip measurement entirely. No mode supplies a publisher signature or qualifies a release.

Use rebuildReviewSubject with independent parent and edits. Supply releaseBinding with the trusted publisher directory, maintainer identity, public key and independently replayed capabilityReport. Pass that binding to statementFor before requesting the reviewer signature. verifySubmission requires the same independent context, trust and exact files. It compares the full final serialization, checks both document references and reproduces the standards witness. The optional compact form retains every verification row and binds the recomputed dependency proof by digest. Neither projection has been admitted here. Check final admission and hosted receipts separately before proposing any release.

Replayed #33 against this exact child. The independently regenerated transcript matches the checked-in document and accounts for 8,592 escaped bytes. It leaves 21,301 for the standards witness. All 35 advertised capabilities were inventoried, 21 mutations rejected and 11 checks exercised on both engines. The transcript accurately reports runtime.accepted as false. A disposable signed review submission with that transcript failed despite success telemetry. The signature now covers the independent capability report digest as well.

## Two-document refusal

The recorded replay applied exactly the witness projection and the regenerated capability transcript in memory. A byte comparison against the original serialization allowed only these two JSON bodies. The resulting 8,388,249 bytes hash to SHA-256 038907048b0bc411482b0817c8ba749a97792b4ce9910f1f27b98c7a8b54a3a6. The report includes both body differences and the recomputed subject.

Both local engines re-evaluated the materialized distribution. Neither rank 25 finding recurred. Target rules 27 and 28 passed. Both engines still refused ranks 30 and 32 and reported zero admitted profiles. The separate independent standards checks passed all 36 profiles. A signed local review with the exact two documents and success telemetry failed on the negative runtime vector. No release, staging operation or publisher signature was issued.
