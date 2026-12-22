# Reviewing release proposals before signing

The tested successor combines the admission rules from #19 and collaborative SCM from #29. The pinned seed first builds the compiler. The new compiler then emits the same signing policy for Studio, SCM and the MCP client. The intermediate image is never selected for review.

| Output | SHA-256 |
| --- | --- |
| Compiler image | `941db3da9951fe453b9a2e94825ed852c67a5b484c40ad7befd5796d69b59e8a` |
| Reviewed image, 8,385,529 bytes | `7ee0c5f83d1227d02ef16d80761ad5c17b2d946f4461f86e785b36c14d72d23c` |
| Reviewed kernel | `cda7750491448860642a33e824fa568f1a1212ffa77777fa6e7c0fdedddec4eb` |

## What the signer checks

The compiler projects the candidate fields, subject names, version rules and ledger predicates from the statement producers. The [review model](../../build/dispatch-model/models/release-review.json) chooses the permitted intent, staging and receipt fields. The existing Testnet contract supplies the signal and telemetry expectations. The review operation reconstructs the complete statement, payload and DSSE pre-authentication encoding from the reviewed input. It checks a fresh workspace head and the current selection and signer before handing the exact bytes to custody.

An ordinary graph change gets the generated default version. It cannot supply an explicit upgrade version, release receipt or staged assets. A kernel handoff requires the successor version, verified release receipt, matching parent, kernel head, chunk set and release telemetry. The browser records the SHA-256 of each canonical staged predicate in the proposed artifact row. Countersigning compares that digest, the selected proposal and the artifact's complete production envelope. Previously staged rows lacking this binding require fresh review and staging.

The [MCP client adapter](../../build/dispatch-model/src/mcp-release-review.mjs) takes an independently approved image digest. It reads only JSON descriptors from the selected image. The client provides a current intent reader, GraphQL transport and signer. Opening a review returns the comparison and a single-use signing method. No private key enters the model, GraphQL request or review object.

## Observations

| Path | Candidate revision prefix | Accepted control | Refused changes |
| --- | --- | --- | --- |
| Studio | `70776e9fb025` | Chromium signed the displayed operation and bound Testnet signal | Signing bytes, subject, artifact, live parent and edit after preparation |
| SCM | `87eb2e240faa` | Chromium reopened a sealed draft, signed, read back the queue and then dismissed the draft | Signing bytes, subject, artifact and live parent |
| MCP | `90da422e0203` | Both engines produced the same revision. A disposable signer verified one signature per run. | Changed summary, operation, parent, version, signer, artifact set, intent, envelope, receipt, telemetry or image pin and reuse of a signing handle |

Refused browser submissions made zero ledger writes. The MCP checks made no submissions. Separate countersignature adapter tests accepted a constructed chunk and kernel head and refused ten altered envelopes for each. The SCM and MCP comparisons matched an independently constructed kernel proposal and each rejected ten changes to its receipt, staging order, telemetry or target version. The two-author Chromium regression also passed, including clean and canceled rebases, conflicts and a missing queue readback. Native and portable staging each passed 86 checks. The admission suite reported zero differences and refused 18 deliberately changed records.

## Reproduce

From `build/dispatch-model` with the locked dependencies installed, set `CHROMIUM` to a local browser executable if necessary. Run sequentially.

```sh
node --max-old-space-size=1900 bootstrap/release-models.mjs
node tests/release-models.mjs
node tests/release-artifact-review.mjs
node tests/collaborative-scm.mjs --release-models
node tests/collaborative-scm.mjs --release-models --collaboration
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/release-models.json
node --max-old-space-size=1900 tests/admission-parity.mjs --bundle build/release-models.json --require-parity --evidence build/release-admission.json
node tests/admission-parity-mutations.mjs build/release-models.json build/release-admission.json
```

All runs used isolated workers, a fixture ledger and disposable accounts. Positive graphical submissions were graph proposals. The artifact examples test comparison only. Publisher-backed kernel staging and activation remain separate work in #30 and #35. The combined image has 3,079 bytes of room under the current workspace limit.
