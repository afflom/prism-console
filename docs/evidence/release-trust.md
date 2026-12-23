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
| **Latest rules**, `--release-eligibility` | `f844b1ef…` | 8,344,132 | 44,475 |
| The latest rules and the [account rules](account-control.md), `--account-eligibility` | `9a4b1579…` | 8,355,807 | 32,800 |

**Two of these rules have changed since:** see [Latest rules](#latest-rules). The sections before
it describe `312b87db`.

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
  that of the old translator with the test's own decision on what was complete. 44 ledgers
  give another answer than before.
- With `complete` turned off, all 2,250 equal the old translator.
- 28 named ledgers, among them a grant with its revocation in a second batch. That batch
  fails, is refused, is not JSON, is empty, is shorter, or lacks content, body or place in the
  log. The old translator picks the revoked operator's release in each. The new one picks
  the maintainer's.
- A failure followed by a complete refresh, and the other way around.
- Each of the 40 values in the model matters: change one, and some ledger gives another answer.
  For `site.digestRequired` that is a named one, because every random manifest has a digest.
- The compiler refuses nine changed rule sets, among them the first version.
- Both engines reproduce the image and pass 86 staging checks each. #31's ownership checks
  (37 and 26, at `a945f6c5`) pass. #30's journey passes on both engines on a private copy
  (`3f9fecc1…`).
- Open groups and the 18 `requireMatch` functions are the same as in `823780b8`, but that
  review does not carry over to this image. Not run: Chromium, since the console is the same.

## Latest rules

The [independent review of `312b87db`](https://github.com/afflom/prism-console/pull/8#issuecomment-7984763939)
asked for two changes. Version `prism.release.selection.v3` makes them and nothing else.

| Rule | `312b87db` | Now |
|---|---|---|
| `certificates` | One matching claim made a key a maintainer. Role, issuer and revocation of the certificate itself were not read | `"role":"maintainer"`. The document goes through `readDirectory`, the same reader that decides private access, and only its current maintainers count |
| `site.digestRequired` | `false` | `true` |

A linked Google account no longer matters. A contributor with one stays a contributor, and a
revoked maintainer is out. If one row of the directory is malformed or lists a key twice,
nobody counts, as for private access. Certificates still count only if DNS lists no keys.

[Test](../../build/dispatch-model/tests/release-eligibility.mjs) and [report](release-eligibility.json):

- 1,200 random signed ledgers with random directories. The test decides by itself who may
  sign. Every request and release equals that of `312b87db` when it gets only those keys.
  162 ledgers give another answer than `312b87db` with the full directory.
- 20 named cases, among them a revoked maintainer with and without a linked account, a linked
  contributor, one key listed as revoked and as current, and a site manifest with the right,
  no and another digest.
- The compiler refuses seven other rule sets, among them the ones of `312b87db`.
- Both images: reproduced on both engines, 86 staging checks on each engine, and #31's
  ownership checks (37 and 26).

**Two things to know before release:**

1. **A revocation alone does not take a release down.** If a maintainer is revoked and another
   one has a release, the next refresh picks that. If there is no other release, the edge keeps
   the old one, because it can't tell this from an outage. That is `staleSeconds: null`, which the
   review asked to keep until someone decides.
2. **An older directory file no longer counts.** The published `proposals.json` must name its type
   and publisher. If it doesn't and DNS lists no keys, no signed release is accepted.
   I could not read the live file from here, so please check it.

## For the reviewer

[release-trust-sites.json](release-trust-sites.json) lists 34 callbacks in 12 functions of the two
latest images. Seven functions are byte-identical to the ones at `f70602de`, and 11 to the ones in
`312b87db`. Only `resolveEdgeKernel` is new since the last review. The list leaves out logical
operators, zero, one and booleans, so please read the
[source](../../build/dispatch-model/src/release-trust.js) and the
[change to it](../../build/dispatch-model/bootstrap/release-trust.mjs) too.

What stays in code, besides reading and decoding: a signature has 64 bytes or is base64 text,
only the first signature of a record counts, a leading `v` in a version is ignored, records
sort by log index, and 32 joined assets stay in memory.

## Reproduce

From `build/dispatch-model`, after the steps in [measured-profile](measured-profile.md):

```sh
node --max-old-space-size=2400 bootstrap/measured-profile.mjs build/signing-machine.json build/identity-fields.json --identity-fields
node --max-old-space-size=2400 bootstrap/measured-profile.mjs build/signing-machine.json build/release-trust.json --release-trust
node --max-old-space-size=2400 bootstrap/measured-profile.mjs build/signing-machine.json build/release-eligibility.json --release-eligibility
node --max-old-space-size=2400 bootstrap/measured-profile.mjs build/signing-machine.json build/account-eligibility.json --account-eligibility
node tests/release-trust.mjs
node --max-old-space-size=2400 tests/release-eligibility.mjs
node --max-old-space-size=2400 tests/release-sites.mjs --trust
```

`1b420669` and `823780b8` still reproduce and stay the controls.

## Independent selection review on the combined editor

The review applies to the [combined editor](workspace-editor.md) only,
`263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e`.
It uses disposable identities and an in-memory ledger. It makes no claim
about the deployed directory, actual publishers or release acceptance.

The two groups have 11 and 23 callbacks. All 12 enclosing functions
match the declarations in `d96a42f5`. The verifier checks the ordered
v3 callback digests again and checks that each occurrence is inside
the reviewed function. The earlier image keeps its original inventory.

| Functions | Scope of the review |
| --- | --- |
| `rekorPostJson`, `rekorFetchSortedEntries`, `resolveChunkedAsset` | Transport, log ordering, complete batches when required, and joining verified parts. The model specifies the endpoints, retry and batch limits, record type and candidate count. |
| `verifyRekorEnvelope`, `recordSigner`, `decodeKernelBundle` | First-signature verification, key extraction, bundle decoding and digest comparison. |
| `versionAllows`, `statementFits`, `firstVerified`, `verifyAndDecodeKernelEntry` | Apply the component comparisons and record patterns and decode the first matching record. |
| `resolveDelegatedOperatorKeys`, `resolveEdgeKernel` | Apply modeled grant, revocation, certificate, signer, source order, digest and cache rules. The processor replays the delegation log oldest first. |

Run from `build/dispatch-model` after building the images for the
combined editor review.

```sh
node tests/selection-review.mjs
node --max-old-space-size=2140 tests/selection-compiler-review.mjs
node --max-old-space-size=2140 tests/composed-review.mjs
node --max-old-space-size=2140 tests/unpinned-functions.mjs build/transaction-editor.json --selection
node --max-old-space-size=2140 tests/editor-review.mjs --transaction-editor
```

Both execution paths passed 30 explicit cases each. These include
operator patch limits, revoked and restored grants, a missing second
batch containing a revocation, signed chunks, certificate eligibility,
DNS precedence and site fallback. A missing batch disqualified the
operator while retaining the maintainer release. Offline refresh kept
the last verified release under the existing unbounded stale policy.

Both compilers refused refresh intervals of 59 and 301 seconds and
three substitutions to the digest, completeness and certificate rules.
Changing the refresh to 120 seconds produced identical bytes at
`3fe248714fb54f43ea925d00e792c530dd939fae66339eee6d0c9f073c265c3b`.
The worker kept the cached release one millisecond before the configured
boundary and read the new release at that boundary, at 300 seconds
on the parent and 120 on the child.

The independent verifier refused substitutions to 38 fixed fields and
five invalid refresh values. Changing any one of the 12 enclosing
functions in both the library and served worker together failed with
`Changed release helper`. All 106 browser and 57 edge relocation
controls failed as intended. A page substitution withdrew all 189
image-specific classifications including storage. The combined image
has 337 generic and 572 application callbacks across 909 sites, with
17 nonempty application groups. No publisher gate or served byte changed.
