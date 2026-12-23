# Trust choices of the edge release rules

The independent reviews of [release-sites](release-sites.md) found trust choices that the edge
translator still made in code. This step moves them into the release model and closes one gap:
**an incomplete read of the delegation ledger now gives no delegated operators.** Before, a
revocation in a batch that failed was skipped, and the revoked operator counted until the
next refresh.

| Image | SHA-256 | Bytes | Left for both documents |
|---|---|---|---|
| Before, [identity-fields](identity-fields.md) | `95154a62…` | 8,342,210 | 46,397 |
| After, `--release-trust` | `312b87db…` | 8,344,480 | 44,127 |

Files: [model](../../build/dispatch-model/models/release-trust.json),
[code](../../build/dispatch-model/src/release-trust.js),
[transform](../../build/dispatch-model/bootstrap/release-trust.mjs),
[pins](../../build/dispatch-model/verifier/release-trust.mjs).

## The rules in the model

| Rule | Value | Same as before? |
|---|---|---|
| `delegation.complete` | An incomplete read gives no operators | **No** |
| `delegation.grant` | Exactly `…/predicates/agent-delegation/v1`, for the role `operator` | **No.** Any type that contained `agent-delegation` counted. The kernel itself already writes and reads only the exact type |
| `delegation.revoke` | Any type that contains `agent-revocation`, whatever role it names | Yes. It stays wide on purpose |
| `certificates.any` | A claim with the role `maintainer`, **or** one from either listed issuer, makes a key a maintainer | Yes, see question 1 |
| `certificates.withDnsKeys` | Certificates count only if DNS lists no keys | Yes |
| `site.digestRequired` | The last source may leave out its digest | Yes, see question 2 |
| `staleSeconds` | No limit on how long an old release is kept if every refresh fails | Yes, see question 3 |
| `paths` | The five document names | Yes |

Only `refreshSeconds` can be edited in Prism. The compiler refuses any other change to
these rules, as before.

## When a read is complete

- The index answers with a list.
- Every id in it comes back, with a body and its place in the log.
- Every body can be read, and no record that names a maintainer's key lacks its content.

If not, maintainer releases still work and the next complete refresh brings the operators
back. A stranger can write to the same ledger, so a stranger's record without content, with a
broken key or of another kind changes nothing.

This can't see a record that the index itself leaves out. And if the log keeps an id in its
index that it can never return, operator releases stop until that is fixed.

## Proof

The [test](../../build/dispatch-model/tests/release-trust.mjs) wrote this
[report](release-trust.json):

- 2,250 random signed ledgers with faults, four visits each. Every request and release equals
  that of the old translator with the test's own decision on what was complete. 40 ledgers
  give another answer than before.
- With `complete` turned off, all 2,250 equal the old translator.
- 28 named ledgers, among them a grant with its revocation in a second batch. That batch
  fails, is refused, is not JSON, is empty, is shorter, or lacks content, body or place in the
  log. The old translator picks the revoked operator's release in each. The new one picks
  the maintainer's.
- A failure followed by a complete refresh, and the other way around.
- Each of the 40 values in the model matters: change one, and some ledger gives another answer.
- The compiler refuses nine changed rule sets, among them the first version.
- Both engines reproduce the image and pass 86 staging checks each. #31's ownership checks
  (37 and 26, at `a945f6c5`) pass. #30's journey passes on both engines on a private copy
  (`3f9fecc1…`).
- Open groups and the 18 `requireMatch` functions are the same as in `823780b8`, but that
  review does not carry over to this image. Not run: Chromium, since the console is the same.

## For the reviewer

[release-trust-sites.json](release-trust-sites.json) lists 37 callbacks in 12 functions.
Seven functions are byte-identical to the ones at `f70602de`. New or changed:
`rekorFetchSortedEntries`, `recordSigner`, `statementFits`, `resolveDelegatedOperatorKeys`
and `resolveEdgeKernel`. The list leaves out logical operators, zero, one and booleans, so
please read the [source](../../build/dispatch-model/src/release-trust.js) too.

What stays in code, besides reading and decoding: a signature has 64 bytes or is base64 text,
only the first signature of a record counts, a leading `v` in a version is ignored, records
sort by log index, and 32 joined assets stay in memory.

Three values are as they were, and now easy to change. **Should they change?**

1. When DNS lists no keys, any certificate with a claim from `https://accounts.google.com`
   makes its key a maintainer, whatever role the claim names. Requiring the role as well is
   `"any":[{"role":"maintainer"}]`.
2. `site.digestRequired: true` would refuse a site manifest without a digest.
3. `staleSeconds` could limit an old release, at the cost of an outage when it runs out.

## Reproduce

From `build/dispatch-model`, after the steps in [measured-profile](measured-profile.md):

```sh
node --max-old-space-size=2400 bootstrap/measured-profile.mjs build/signing-machine.json build/identity-fields.json --identity-fields
node --max-old-space-size=2400 bootstrap/measured-profile.mjs build/signing-machine.json build/release-trust.json --release-trust
node tests/release-trust.mjs
node --max-old-space-size=2400 tests/release-sites.mjs --trust
```

`1b420669` and `823780b8` still reproduce and stay the controls.
