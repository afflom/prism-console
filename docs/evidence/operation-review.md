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
