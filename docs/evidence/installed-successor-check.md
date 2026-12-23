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
