# Submission operation and signing-byte checks

From build/dispatch-model, build the [grant and version parent](grant-policy.md)
and run

```sh
node bootstrap/measured-operands.mjs --operation-review
node tests/stage.mjs --bundle build/operation-review.json
node tests/operation-review.mjs
node tests/operation-review.mjs --compiler
```

Both engines produced the same 8,174,587 bytes from 7514e4cb,
SHA-256 `f68290ecd837d1bfa3ca01547acc4a20dd3d4326f0a7b5ee02eb737511b686cf`.
There are 214,020 bytes available. Each engine passed 17 script
chunks and 86 checks. Worker bytes did not change.

The [rules](../../build/dispatch-model/models/operation-review.json)
extend graph.authoring.releasePolicy under the existing controller
guard. The consumer checks the DSSEv1 pre-authentication encoding
with UTF-8 byte lengths, compares the exact prepared statement when
present and verifies the final result against the preceding changes.
A graph submission cannot stage artifacts. A kernel submission still
requires admission, matching parent and kernel, an exact output set,
a bundle, unique artifact IDs and positive standards evidence.

The test exposes the inner operation check and uses a controlled
admission decision. It compares 83 outcomes to the emitted parent,
including altered bytes, Unicode lengths, duplicate signals, omitted
telemetry, minimum staging, rejected receipts and incomplete evidence.
Each of 24 policy values changed an outcome. This exercises local
comparisons only. No real signature or submission was made.

All 733 prior approvals remain intact. The 82 open sites include these
nine under releaseReview, in emitted order. Previously reviewed
predicates remain separate.

| Callback | SHA-256 |
| --- | --- |
| wire | `32781bd25ce05443c631b255e4a87842e15d3a9fde778078ab65be1226bfd13d` |
| checkOperations | `5e79bfde4787081fb50cc3634f09def63de39a32102401d6f5dbf0434256033e` |
| (anonymous) | `b55c8f674f5dcd0c78babb74c94e4616f05dc06a40ab67e5cfe8f91311705dda` |
| (anonymous) | `eb244a3e705b4726a79d2444d1640fbad1bf1c4c33d39ae5dcd7b7101413892d` |
| (anonymous) | `530e00b315075bee9a5d4e7aa607501078fea9e621af9fa3ac7fa6d5dd459ae8` |
| (anonymous) | `395b46295f65bd60430c700237c17fac4679caa3c94f91715bb88166b9052dd4` |
| (anonymous) | `36ad329484219927eb6ee916fb32664b7360ce88f8e1d8bb8ace34ea183db8dd` |
| (anonymous) | `43f1ebdd28e7ecd7d2a88d16259ab4ec1ffa60f784c6dc8dba4092ecd7947139` |
| (anonymous) | `8df1e53ae33e3abd66317a1182d71ef606c5f2cb075631c547e53417f1534dc2` |

## Independent authorization check

With the two pinned images above, run from build/dispatch-model

```sh
node tests/operation-wire-review.mjs --parent
node tests/operation-wire-review.mjs
```

The test drives the emitted authorize entry point with the emitted Testnet
contract and an independent encoder. It uses a simulated receipt check
and records calls to a local function in place of a signer. It never
connects to a publisher or signs a statement.

On both 7514e4cb and f68290ec the four combinations of SCM or MCP with
graph or kernel changes delivered the expected predicate and exact
pre-authentication bytes. The 44 negative cases stopped before signing.
The test checks the order and contents of the reviewed operations,
prepared statement, UTF-8 payload, staged artifact identifiers, parent
version and revision, signer, summary and receipt identity. It distinguishes
changes already present at review from changes while the parent is read.

The nine digests above matched the generated wire and checkOperations
functions and their previously unreviewed nested predicates. The other
two nested predicates already had reviews. This check does not establish
receipt admission or approve the enclosing releaseReview function.

## Proposal authorization and countersignatures

The nine independent approvals from [8012779051](https://github.com/afflom/prism-console/pull/8#issuecomment-8012779051)
are bound to their releaseReview owner. The two previously reviewed
predicates keep separate pins. Eighteen digest and owner substitutions
failed on both f68290ec and the successor below. Both engines refused
all four operation policy mutations. The default issuer UI diagnostic
5f626c4c retained 741 reviews with 74 open after this update.

```sh
node bootstrap/measured-operands.mjs --proposal-decisions
node tests/stage.mjs --bundle build/proposal-decisions.json
node tests/release-artifact-review.mjs --operation-review
node tests/release-artifact-review.mjs --proposal-decisions
node tests/operation-wire-review.mjs --proposal-decisions
node tests/operation-review.mjs --proposal-decisions
node tests/operation-review.mjs --proposal-decisions --compiler
```

The [decision rules](../../build/dispatch-model/models/proposal-decisions.json)
extend the same guarded release policy. Both engines produced
`1d51b81abee018b73ca523c9349da9f8d6bd33e0348a0714bba1092e85d16a73`,
8,177,829 bytes with 210,778 available. Each passed 17 script chunks and
86 staging checks. The edge worker is identical to f68290ec. This
variant is independent of the issuer UI diagnostic.

The installed proposalReview wrapper and releaseReview code matched
independent graph statements on studio, SCM and MCP at three parent
versions. Each of the two artifact types and both kernel routes refused
ten changed inputs. Each kernel route also refused eight changes during
the parent refresh before reaching the signing callback. Replacing
an admitted receipt with an identical copy failed. All decision fields
were read. The independent signing test matched four inputs and refused
44 altered requests. The 83 operation comparisons and 24 rule checks
still pass. These tests use a local receipt fixture and signing recorder.

742 reviewed callbacks remain intact, with 73 open. The following five
remain for independent review under recordAccountAction.

| Callback | SHA-256 |
| --- | --- |
| releaseReview | `21cf0b5e6910373be3b91d35300de7b844a6fde6170152dbed7364eeefa2c042` |
| compare | `ca3a0c0a133995d9ac773e578b019b9c4960ffa392f634ed10877ef61177e6bb` |
| authorize | `7ea9b1e0cf705e6ab8a52396b3555e95fbf1ac82e8932236bdf713729ad25e67` |
| countersign | `af577cfc00efcb45f77a11d124253b36bad0f49f999399aaa50a4a41f8d7479e` |
| proposalReview | `39a3a7cae0496a55afc73182d1f90341113d5a140bb7a75ec76f770f0321fbcf` |
