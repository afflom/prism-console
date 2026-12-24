# Private application runs and assistant revocation

This variant of [combined enrollment](combined-enrollment.md) selects
the private tool request and reply fields, account collection, exact
alias and key, revocation patch, confirmation field and notice from
[the interaction model](../../build/dispatch-model/models/private-rows.json).
The implementation retains authenticated calls, draft key derivation,
the matching identity pair and a signer check before submission.
The edge worker is unchanged from 54f2c2b8.

In build/dispatch-model start with the signing reader and the combined
enrollment image. Use a fresh destination for the build.

```sh
node bootstrap/measured-operands.mjs --private-rows
node tests/interaction-rules.mjs 8000 --private-rows
node tests/private-rows.mjs
node --expose-gc tests/stage.mjs --bundle build/private-rows.json
node tests/private-rows.mjs --compiler
```

Both engines emitted 8,159,885 bytes with SHA-256
`05fb6138d196370426eb2225c036dabb8056d358d9755d7570eb6cdf276b309b`.
Both passed 17 script chunks and 86 checks. All 8,000 interaction
sessions matched, including 193 drawer sessions. The verifier rejected
six changed callbacks, five altered model values, the old helper set
and a stale compiler guard. At e24b2de the child retained all 700
reviewed callbacks and 114 remained open, including the six row sites.

The explicit controls use recording stand-ins for network and signing.
They exercise a zero transition, an account update that leaves a second
key with the same alias untouched, and a delegated revocation through
signature and receipt. Ten failure paths cover outer and nested tool
errors, missing transition, unmatched and duplicate agents, unchanged
account, wrong prepared alias, lock during preparation, key replacement
during signing and absent receipt. The complete delegated path caught
an earlier local binding collision before publication.

## Independent review

[The six approvals](https://github.com/afflom/prism-console/pull/8#issuecomment-8012104311)
are tied to the precise owner and SHA-256 on 05fb6138 and 5c182ab6.
All twelve digest and placement substitutions failed. After the four
worker approvals and these six approvals, the private-row variant has
710 reviewed and 104 open. The shared image has 708 reviewed and 107
open. The prepared alias, live signer and receipt checks are exercised
through the full signing path. The reviewer also noted a malformed
response with an empty primary PAE field and valid alternate spelling
would fail signature verification. No such response is treated as
successful by these tests.
