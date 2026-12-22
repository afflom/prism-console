# Standards Witness Verification Report (`migration/standards-witness`, PR #32)

Generated and verified a catalog-bound `uor.standards-conformance-witness.v1` from fresh dual-engine observations of the exact pre-attachment candidate distribution `build/handoff-files-child.json` (`197b975a...`).

## Candidate Identity & Witness Digests

| Field | Value |
|---|---|
| Bundle file | `build/handoff-files-child.json` |
| Bundle SHA-256 | `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd` |
| Bundle BLAKE3 (`kernelBundleBlake3`) | `blake3:4d260f0b2481b7929c4c73f00758269c15d8a2937c623ce8cf5628e0a0b28d6e` |
| Kernel SHA-256 (`kernelSha256`) | `e60b1251eb3fd632fb8f0bcc54691e4217d5228b8e94ba9f4c8d6f3cbc60896c` |
| Source BLAKE3 (`sourceBlake3`) | `blake3:8a59e62d1c26c5497ea76c3ee1e758aec8ced2611430d2eda3f8008cdc077c07` |
| Catalog BLAKE3 (`catalogKappa`) | `blake3:1985ee341e26c577053f7488d2344f4d57ab1746c1f99ce2dfa9117814b1946d` |
| Standards inventory | `36` unique profiles (`failedProfiles: []`, `unverified: []`) |
| Generated witness SHA-256 | `098663377f5ae406bdf96c94adff7e5dc25e62c8f59ce30e8a12a796b54a071f` |
| Generated witness BLAKE3 | `blake3:0940363c7a4112f1e937a137c1ed1368bbdb0a8a413a9f9c2f92005fd9f7d50f` |
| `recordsDigest` (native & portable) | `blake3:94840bfc46c8307109b9822a577ac994c7d79041337fdf2ee6fcfdf5ffa8ab61` |
| `dependencyClosure.aggregateDigest` | `blake3:6c224ced0cb6987f9afe0cbc829fb787e29b75305a7437542c154eca033160f2` |
| Archived historical 1.51.0 fixture tested | `true` (`work/live_artifacts__standards-conformance-witness.json`) |

## Dual-Engine Execution Summary

Executed fresh via `tests/factor-probes.mjs --workspace build/handoff-files-seed.json build/handoff-files-child.json --edits models/witness-catalog-authority.json --edits models/handoff-release-files.json` (producing `build/workspace-probes/197b975a.../standards-report.json`), then validated by `tests/standards-witness.mjs` and `tests/stage.mjs --bundle build/handoff-files-child.json` (86/86 checks passed on both engines).

| Engine | Profiles Passed | Positive Checks | Negative Checks | `recordsDigest` |
|---|---:|---:|---:|---|
| `native` | 36 / 36 | 36 | 79 | `blake3:94840bfc46c8307109b9822a577ac994c7d79041337fdf2ee6fcfdf5ffa8ab61` |
| `portable` | 36 / 36 | 36 | 79 | `blake3:94840bfc46c8307109b9822a577ac994c7d79041337fdf2ee6fcfdf5ffa8ab61` |

## 36-Profile-by-Engine Matrix

Every row passed identically on both `native` and `portable` engines with `conformance: "full"` and `failedChecks: 0`. `asd.ste100` executed 9 negative controls (2 for all other 35 profiles), totaling 36 positive and 79 negative checks per engine.

| Standard ID | Authority | Validator (`ref@version`) | `validatorIntegrity` | + | - | Native | Portable |
|---|---|---|---|---:|---:|---|---|
| `ietf.rfc8032` | IETF | `node:crypto@22.23.2` | `sha256:3517c2df0b2f8cd7f422b4b8450ef81c6889f08eb03e281d6de9079b15e6a327` | 1 | 2 | pass | pass |
| `ietf.rfc3986` | IETF | `uri-templates@0.2.0` | `sha256:c4a27b2e7f491d4c4f5fec42cac38daa9da69518733aa78d396f86b0a58aedb7` | 1 | 2 | pass | pass |
| `iso.11179` | ISO/IEC | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `iso.19450` | ISO | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `omg.uml-2.5` | OMG | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `openid.oidc-core-1.0` | OpenID | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `w3c.webauthn-2` | W3C | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `w3c.wai-aria-1.2` | W3C | `html-validate@11.29.0` | `sha256:3afa6ec5bf2abbe0839199be0e63ceaabb22d165faa8ffc28091fafda9996893` | 1 | 2 | pass | pass |
| `asd.ste100` | ASD | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 9 | pass | pass |
| `mcp.2025-11-25` | Anthropic/MCP | `@modelcontextprotocol/sdk@1.32.2` | `sha256:7a8d6f79ee52e2bf7cfe23f2d79f7e3c0ab6a3912a340ec345d6ff014534d59d` | 1 | 2 | pass | pass |
| `slsa.v1` | OpenSSF | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `semver.2.0.0` | SemVer | `semver@7.8.6` | `sha256:0a3f93689bb0be4e2fcdabc585da62ae24695f1abefc6974d68968c8918af381` | 1 | 2 | pass | pass |
| `w3c.appmanifest` | W3C | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `w3c.service-workers` | W3C | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `w3c.dtcg-1.0` | W3C DTCG | `css-tree@3.2.1` | `sha256:bd734f2de92e7a254bd05970fa83b30f8be9ed73e33577065a1529e59843cfd4` | 1 | 2 | pass | pass |
| `w3c.wcag-2.2` | W3C | `culori@4.0.2` | `sha256:1cfe84e326d4aae05edb018d34304a376eacab18b29d591aea39bea34b2fda04` | 1 | 2 | pass | pass |
| `iso.9241-110` | ISO | `html-validate@11.29.0` | `sha256:3afa6ec5bf2abbe0839199be0e63ceaabb22d165faa8ffc28091fafda9996893` | 1 | 2 | pass | pass |
| `w3c.activitystreams-2.0` | W3C | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `schema.org` | Schema.org | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `w3c.media-session` | W3C | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `material.m3-adaptive` | Google M3 | `css-tree@3.2.1` | `sha256:bd734f2de92e7a254bd05970fa83b30f8be9ed73e33577065a1529e59843cfd4` | 1 | 2 | pass | pass |
| `ietf.rfc9728` | IETF | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `ietf.rfc8414` | IETF | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `ietf.rfc9110` | IETF | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `graphql.oct2021` | GraphQL | `graphql@17.1.0` | `sha256:595321c520cc5e879a280b3e2f1fe1ec04c6e0aba389be3b5e3d4def6d625c86` | 1 | 2 | pass | pass |
| `opentelemetry.otel-1.0` | CNCF | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `cloudevents.1.0` | CNCF | `cloudevents@10.0.0` | `sha256:01b126b3e9fb9ae7e5de11620234f95bb756a34620dc290e7491f10b68d5038c` | 1 | 2 | pass | pass |
| `ietf.rfc6570` | IETF | `uri-templates@0.2.0` | `sha256:c4a27b2e7f491d4c4f5fec42cac38daa9da69518733aa78d396f86b0a58aedb7` | 1 | 2 | pass | pass |
| `wasi.p2` | Bytecode Alliance | `wasm-tools@1.258.0` | `sha256:ea93fb629a38fa65d7ee6e288dcdd550f6692c7ecfb5b245cce99e8942ebee02` | 1 | 2 | pass | pass |
| `ietf.oauth-cimd` | IETF | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `ietf.rfc8707` | IETF | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `json-schema.draft-07` | JSON Schema | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `ietf.rfc7636` | IETF | `node:crypto@22.23.2` | `sha256:3517c2df0b2f8cd7f422b4b8450ef81c6889f08eb03e281d6de9079b15e6a327` | 1 | 2 | pass | pass |
| `in-toto.v1` | Linux Foundation | `ajv@8.20.0` | `sha256:1f9033ee5a6515e7d76938b7072941862d1ed228a6879cc7fe10cdeb75107989` | 1 | 2 | pass | pass |
| `ietf.rfc7517` | IETF | `jose@6.3.1` | `sha256:e964685b9096f885465aa6af16054c968077fd119916285e8e766eb1dd093763` | 1 | 2 | pass | pass |
| `w3c.wasm-core-1.0` | W3C | `uor.prism-in-kernel-verifier@7.9.0` | `sha256:e60b1251eb3fd632fb8f0bcc54691e4217d5228b8e94ba9f4c8d6f3cbc60896c` | 1 | 2 | pass | pass |

## Dependency Closure Proof

`buildStandardsDependencyClosure` in `verifier/standards-witness.mjs` hashes each profile's exact inputs (`standardId`, `authority`, `artifactPath`, `artifactKappa`, `validatorRef`, `validatorVersion`, `validatorKind`, `validatorIntegrity`, `catalogKappa`, `kernelSha256`, `sourceBlake3`) into a sorted per-profile closure list and computes `aggregateDigest` (`blake3:6c224ced0cb6987f9afe0cbc829fb787e29b75305a7437542c154eca033160f2`) alongside `recordsDigest`. `verifyStandardsDependencyClosure` recomputes and checks every field, proving any reused observation fails closed on single-byte drift of any input.

## Negative Rejection Results

### Independent Verifier (`verifyStandardsWitnessNegativeCases` — 19 / 19 rejected)

| Negative Case | Rejected | Rejection Reason |
|---|---|---|
| `pendingPlaceholder` | yes | `catalogKappa does not match candidate catalog` (`undefined`) |
| `relabeledHistoricalWitness` | yes | `oauthProtocolModelKappa differs from served model` (real archived 1.51.0 witness relabeled with candidate header digests) |
| `staleCatalog` | yes | `catalogKappa does not match candidate catalog` |
| `wrongAuthorityField` | yes | `Witness differs from policy for authority` (`WRONG-AUTHORITY` vs `IETF`) |
| `oneByteValidatorIntegrity` | yes | `different validator` |
| `oneByteArtifactKappa` | yes | `artifactKappa differs from observed result` |
| `oneByteModelKappa` | yes | `flowControlKappa differs from served model` |
| `oneByteWitnessBytes` | yes | `dependencyClosure aggregateDigest mismatch` |
| `duplicateRowsSameLength` | yes | `unknown or repeated standard` |
| `duplicateRowsAppended` | yes | `standards inventory differs` |
| `incompleteCoverageMissingRow` | yes | `standards inventory differs` |
| `incompleteCoverageZeroNegative` | yes | `missing positive or negative checks` |
| `countExceedsMaximum` | yes | `Witness count outside policy for passedChecks` (limit `4095`) |
| `closureDriftArtifactKappa` | yes | `dependencyClosure recordsDigest mismatch` |
| `closureDriftAuthority` | yes | `dependencyClosure aggregateDigest mismatch` |
| `closureDriftCatalogKappa` | yes | `dependencyClosure catalogKappa mismatch` |
| `closureDriftKernelSha256` | yes | `dependencyClosure kernelSha256 mismatch` |
| `closureDriftSourceBlake3` | yes | `dependencyClosure sourceBlake3 mismatch` |
| `closureDriftValidatorIntegrity` | yes | `dependencyClosure recordsDigest mismatch` |

### Browser Helper Parity (`/manager-app.js` `coversStandards`)

Accepted the generated witness (`true`) and rejected `duplicateRows`, `incompleteCoverageMissingRow`, `incompleteCoverageZeroNegative`, and `oneByteValidatorIntegrity` (`false`).

### Candidate Kernel Replay (`prism_verify_standards` & GraphQL Parity — Native and Portable)

| Metric | Native | Portable |
|---|---|---|
| Baseline (pending placeholder) contradictions | `UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN` (×2), `HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN`, `NON_GRAPHICAL_AUTHORING_FORBIDDEN` | Same |
| With generated witness: Rank 25 count | `2` → **`0`** | `2` → **`0`** |
| With generated witness: `catalogCount` | `36` | `36` |
| With generated witness: remaining contradictions | `HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN`, `NON_GRAPHICAL_AUTHORING_FORBIDDEN` (PR #8 Rank 30/32) | Same |
| With generated witness: overall `allPassed` / `verifiedCount` | `false` / `0` (fail-closed until PR #8 clears Rank 30/32) | Same |
| `execute_graphql` (`verifyPrismStandards`) parity | `true` | `true` |

Kernel rejection codes across both `native` and `portable`:

- `relabeledKernel`: `UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN`, `UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN`
- `staleCatalog`: `UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN`
- `oneByteValidatorIntegrity`: `UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN`
- `duplicateRows`: `UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN`
- `incompleteCoverageMissingRow`: `UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN`
- `incompleteCoverageZeroNegative`: `UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN`

## Live 1.51.0 Publisher Observation

Read-only baseline via `uor-containers` MCP `prism_verify_standards` (which accepts `{ kernelBlake3, kernelSha256 }` and evaluates the live installed distribution): `specVersion: "1.51.0"`, `admissionKernelVersion: "7.8.0"`, `kernelSha256: "965672260ef19f34e348d9215bb5f4cb3f92e077633e0b3ce32719ec0182e4a7"`, `conformanceLevel: "full"`, `allPassed: true`, `verifiedCount: 36`, `negativeChecksTotal: 72`, `contradictions: []`.

> **Cross-PR note for PR #34 (`migration/release-evidence`)**: The candidate kernel's `evidence.standards` service and `tests/contracts.mjs:50` strictly require boolean `handRolledValidators: false`, whereas `verifier/evidence-binding.mjs:214` currently asserts strict numeric `0`. PR #34 should reconcile that check when binding final evidence to the candidate bytes.
