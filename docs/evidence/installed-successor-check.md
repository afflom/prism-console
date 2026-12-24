# First J-29 handoff on the installed review child

The existing [independent review](independent-review.md) provides a
signed installed child for a negative control. The original dd10b701
installation generated 821b46ac, which generated 6d5171d3. The installed
child ran its own translator. Both the detached observations and the
publisher statement verify against the directory and installation
receipt. The observations record runtime.accepted as failed. Neither
signature authorizes a release.

The serving gateway only configures /reviewed-successor with an operator
selection. That selection calls verifiedRelease, which verifies the
candidate, checks capability evidence and then replays the browser and
machine records. For these bytes the capability check fails before
the browser check. A successful J-29 still requires a distinct admitted
successor. Submitting the same incomplete release as its own independent
successor would make the browser test circular.

## Private replay

Use Node 22.23.2 or newer with SQLite support and the checked toolchain
from build/dispatch-model. Set REVIEW to the private #31 stage directory
and PROBES to its build/workspace-probes directory. The latter must
contain the standards-report.json from the independently observed child,
under its complete digest. The review directory contains the original
bootstrap.json (directory and subject), final-review, detached-evidence,
child-installation, child-receipt and child. Use the [bound replay
build](reviewed-origin.md) for build/replay-bound/visible.json. Never
commit the private directory or its files.

```sh
cp "$REVIEW/child" build/installed-successor.json
node tests/capability-transcript-review.mjs installed-successor
node tests/installed-successor-check.mjs "$REVIEW" "$PROBES" --stage
```

The checked image SHA-256 is
`821b46ac3a91408285e15e132a5a9739d50fbcc5287e39e90ef093bdffc5f6f9`.
The #31 capability vectors alone lack the protocol observations required
by #33. The new replay used the installed https://bridge.test resource,
fresh SQLite ledgers, both engines, 11 checks and 35 advertised
capabilities. It rejected 21 altered observations. The new report
independently reproduced the signed failure. The copy with both evidence
bodies used 8,391,256 bytes, exceeding 8,388,607 by 2,649. Admission
refused ranks 30 and 32 with zero verified standards.

## Actual staging

The optional stage step uses a new temporary dd10b701 installation,
a fresh disposable maintainer and a separate SQLite ledger. Its
unconfigured /reviewed-successor returned 404. The test submits the
original child assets in browser order directly to the installed stage
operation. It checks the installation and ledger headers, signs each
encoded part and counts writes, including a restart after the first
successful part. This isolates the staging gate without serving a
positive receipt, supplying synthetic journey rows or submitting a
proposal.

The first nine assets produced 97 entries, including 82 source parts.
The first refusal was part 98, chunk zero of
`/artifacts/runtime-capabilities.json` (4,205 bytes).
The worker returned HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN at rank 30.
The ledger remained at 97 new entries. The temporary installation was
retired. The production handoff, signature and journey requirements
are unchanged.

## Does the combined preview reach the same gate?

Build [combined-live on #8](https://github.com/afflom/prism-console/blob/bc4d1b5/docs/evidence/compiler-parts.md)
and place the exact distribution at build/combined-live.json. With the
same bound replay installation inputs as above, run
`node tests/combined-live-stage.mjs`. This is a separate probe of the
unsigned measurement. The signed child check still requires 821b46ac.

| Input | Successful writes | First refused part | New writes on refusal |
|---|---:|---:|---:|
| Signed child 821b46ac | 97 | 98 | 0 |
| Combined preview 6d0bb02f | 96 | 97 | 0 |

Both runs stopped at the single 4,205-byte runtime declaration, with
BLAKE3 `d7f0f1c5624833e00d7d7697c4a6c7d09a07616c65aad0eb91847f712f2b89a1`
and chunk tag `82db547edf374f50f773d4a12b6e3e7049567275a6a2e018e937a9e4b8c8bb2e`.
Both returned HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN at rank 30. Later
assets, the distribution and the head have no receipts because the
probe stopped. There was no proposal or inventory submission.

The installed worker encodes a 7.9.0 emission. The archived 1.51.0
receiver requires its own 7.8.0 emission and seal. Compare the content
and chunk tag across receivers while keeping their signatures separate.
The compact transport still requires the complete inventory and includes
this runtime declaration inline.

## Combined account display and browser measurement replay

Build [5a7c0e23 on #8](https://github.com/afflom/prism-console/blob/54c0e8f/docs/evidence/account-views.md)
and place the file at build/combined-account-views.json. Run
`node tests/combined-live-stage.mjs --combined-account-views` on a fresh
disposable installation. After the first write, the worker restarted and
reopened the ledger. The first 96 parts were recorded. Part 97 was the
same 4,205-byte declaration with the same BLAKE3 and chunk tag as above.
Rank 30 refused it with HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN and the count
did not increase. This unsigned input supplies no successor receipt.

## Issuer transport staging

Run `node tests/combined-live-stage.mjs --issuer-transport` with
build/issuer-transport.json from #8. The input is e78f20a3, before
any isolated-origin or ledger changes. On a new disposable installation,
one write survived restart and the ledger reached 96 writes. The worker
then refused the 4,205-byte runtime-capabilities.json at part index 0
with HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN (rank 30). The count remained
96. No later part or signed successor is implied by this result.

## Shared browser staging

This check combines the disposable shared-browser installation from #27
with the reviewed-successor gateway in #34. It uses the unmodified
51a56416 candidate and the b2414887 isolated installation as separate
inputs. The test checks both digests and rejects a different selected
installation. No holder identity, external publisher or release key is used.

Run from build/dispatch-model in a checkout containing both changes,
with locked dependencies and the zstd CLI. The shared fixture in #27
at aa3f211 reconstructs both inputs from the tracked seed.

```sh
node tests/shared-browser-fixture.mjs
node tests/combined-live-stage.mjs --shared-browser
```

The empty gateway refused access to /reviewed-successor with HTTP 404.
The installed partitioner staged the candidate in asset order. Each
signing input matched its independent encoding. After a restart the first
write persisted. The isolated ledger accepted 97 writes and then refused
the first and only part of /artifacts/runtime-capabilities.json at rank 30
with HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN. This 4,205-byte part left the
ledger count unchanged. Its position is 98 in the full inventory because
index zero is reserved for the kernel head. This run stops at the first
refusal. It does not claim the head, a completed J-29 or a signed release.
