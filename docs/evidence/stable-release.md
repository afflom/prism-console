# Stable proposal review

**Draft remains blocked.** The public graph-only review draft cannot install a kernel. No new proposal, approval, promotion or deployment was sent to the publisher.

Run the contributor build and then run `node tests/stable-release.mjs` in build/dispatch-model. For a child in another checkout pass its absolute path as the first argument.

The test independently partitioned 197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd into 176 asset parts and 220 distribution parts. It called the candidate kernel's prepareKernelHead through execute_graphql and verified that head and all 396 part signatures with disposable keys. Synthetic receipt identifiers have no publisher authority. The verifier rejected the graph-only draft, missing parts, stale parent and absent signed review.

A separate signed queue fixture covered candidate, approval and promotion subject reconstruction. It refused self-approval, repeated votes and one vote under a two-vote policy. The installed single-vote policy and two distinct test votes passed their respective cases. Two fixture readbacks matched all 42 assets. A changed index byte failed.

For a real review, supply prepareStable with the original bytes of the verified final distribution, trusted directory, fresh stable state, prior release bytes, approved operations, independent #34 verification and #37 rehearsal results and the publisher receipt envelopes. Use the returned request only after checking those records in their authenticated sessions. Re-read the parent and approval policy immediately before the authorized signer proceeds. Verify the SCM readback with reviewQueue. A verified promotion statement still requires independent fresh browser and MCP observations through compareStable. Retain the previous signed inventory and rollback distribution with the #37 operator. No live recovery reference is available here.

The #30 integration records predicateSha256 over each complete canonical staged predicate, including the head. A re-signed head for a different distribution failed, as did an altered predicate digest in the proposed inventory.

The integrated #37 check reconstructs the archived 1.51.0 parent (SHA-256 4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01). It executes an interrupted local activation, retries, rolls back and compares the restored file byte for byte. Changing the interruption status in the audit history is rejected.

## Checking the installation against the promotion

The queue verifier returns the SHA-256 digest of the canonical staged inventory after verifying the candidate and decisions. Pass the review result, two fresh observations and the authenticated staging records to `compareStable(raw, release, browser, mcp, {receipts, directory})`. The verifier reconstructs the staged parts from the distribution, checks the signed predicates and head again and compares the inventory digest with the promoted candidate. Keep the directory snapshot used to check the staging receipts available for that comparison.

The offline run rejected two matching sessions that both reported a substituted index page and the corresponding new distribution digest. It also rejected a replacement receipt identifier with the original valid envelope, missing staging records, a reused session and an individual changed asset. The untouched fixture matched all 42 assets and the interrupted activation exercise restored the archived parent. These are local tests only. The publisher promotion and fresh live observations are outstanding.

## Pre-signing checks for the four service cases

The [#30 service observations](https://github.com/afflom/prism-console/pull/30#issuecomment-7967900439) describe inputs that passed service checks. The independent inventory comparison inside prepareStable rejected all four on both 1497af91 and dc37ea01. Each control had 395 parts plus the head, including 220 distribution references. The tests used disposable signing keys. Neither image is admitted.

- A head missing its last reference and a head exchanging the first two references failed even with the tag list updated and a fresh signature.
- An interface part from 197b975a failed both alone with the head and substituted into the full inventory.
- A single controller part out of nine failed both with just the head and when every other file remained intact.
- The comparison also rejected an otherwise complete inventory missing the second part of /mcp-snapshot.json.

Both fixture queue checks matched all 42 assets and restored the archived parent. The service's ready_to_sign or closure verdict cannot replace this check. Repeat it with the exact final evidence-bearing distribution before preparing any real signing request.

After the contributor build, use the [#35 image recipe](https://github.com/afflom/prism-console/blob/8156304/docs/evidence/publisher-bridge.md#running-publisher-and-cold-recovery). From build/dispatch-model run

```sh
node tests/stable-release.mjs build/combined-handoff.json build/handoff-files-child.json
node tests/stable-release.mjs build/publisher-combined-view.json build/handoff-files-child.json
```

## Compact inventory and first receiver

[The independent comparison](../../build/dispatch-model/verifier/stable-release.mjs) takes the full rows from pre-signing review, fresh publisher directory and ledger readbacks, and the exact bytes of /artifacts/release-inventory.json. The canonical document commits to the kernel, bundle and SHA-256 of all ordered full rows, including the head. Its ordered artifactUuids are checked before fetching any receipts. The verifier re-encodes the document, authenticates every chunk and rebuilds all full rows. The candidate must include the head, every inventory chunk, nine control assets and bundle part zero in that order. The signed candidate commits to these inline rows. Promotion comparison still uses the full digest.

On both 1497af91 and dc37ea01 the synthetic inventory had 396 entries and occupied 437,459 bytes. The document was 33,190 bytes and fit one part. The 12-row candidate statement was 15,994 bytes and its JSON envelope 21,563 bytes. These measurements use the rehearsal operations and disposable signatures. Repeat with actual operations and service framing before any signing request. A larger encoding test also reassembled a multipart document.

The tests reject swapped, missing, repeated and substituted UUIDs, a stale kernel or bundle, a digest over IDs alone, added fields, a missing or wrong inventory chunk, an altered signature, a different receipt returned for the last UUID, a re-signed candidate with the wrong inline duplicate and the previous full candidate.

The stable 1.51.0 receiver computes the [seal with controller 7.8.0](../../work/uor_admission_v2.v1510.rs#L3428-L3456). The dc37ea01 proposal uses 7.9.0. The archived receiver rejected it at Rank 36 before any staged receipt lookup. Its embedded directory excludes the disposable identity. With only that directory replaced, a maintainer authenticated and read an empty queue before and after the same refusal. These are offline negative controls. No compatible first-upgrade receiver has been established.

With a separate checkout of #35 at BRIDGE pointing to its build/dispatch-model directory, run

```sh
node --max-old-space-size=2300 tests/stable-release.mjs "$BRIDGE/build/publisher-combined-view.json" build/handoff-files-child.json --view --parent-intake "$BRIDGE/tests/parent-intake.mjs"
```

## Independent first-upgrade readback

The [archived readback](parent-readback.json) retrieved the 393 accepted fixture records by UUID after staging dc37ea01 through the 1.51.0 worker. The verifier reconstructs the expected 7.8.0 emission receipts, seals and full ordered kernel head from the reviewed bytes. It checks each signature against the supplied directory. The digest of the accepted rows matched [#35's independently captured staging digest](https://github.com/afflom/prism-console/blob/741542f/docs/evidence/parent-staging-dc37ea01.json). Positions 97, 174 and 175 were missing. No full inventory digest was issued.

The ordinary 7.9 verifier rejected the older records. Substitution, duplication and an invalid signature failed the archived comparison. A separate complete synthetic control exercised the full digest and rejected a signed 7.9 chunk mixed into the older inventory and a head for 1.51.0. No synthetic row filled a missing observation. The first-upgrade review is diagnostic and does not change prepareStable or authorize submission.

From build/dispatch-model after generating the dc37ea01 image in #35 at 741542f, set BRIDGE to that checkout's absolute build/dispatch-model directory and run

```sh
node --max-old-space-size=2400 tests/parent-readback.mjs "$BRIDGE" --view
```

### Inspecting a compact queue entry before voting

Use `inspectCompactQueue(raw,request,directory,transport,queue,submissionUuid)`
with the authenticated ready_to_sign entry, an empty approvals array, no
promotion and the UUID retained separately from submission. The verifier
reconstructs the complete signed inventory and inline references and checks
the candidate signature, author, operations, revision and release commitment.
It reports both digests, counts, zero approvals and promotionVerified false.
Use reviewCompactQueue with a positive quorum for the later approval check.
Stable comparison still requires verified promotion.

The dc37ea01 disposable run above matched 396 records and 12 inline entries
before voting. It refused altered identity, status, approval state, signatures,
inventory bytes and inline references. The preview and a distinct vote alone
both failed stable comparison. After simulated signed promotion, altered HTML
failed and the two restored fixture surfaces matched all 42 assets. No live
submission or publisher action was performed.

## First upgrade from archived 1.51.0

Use the [#35 fixture instructions](https://github.com/afflom/prism-console/blob/739c1ef/docs/evidence/parent-control.md)
to build the synthetic 122632bf control. From this branch in build/dispatch-model,
set BRIDGE to the absolute path of #35 build/dispatch-model at 739c1ef.

```sh
node --max-old-space-size=2900 tests/parent-proposal.mjs "$BRIDGE" --parent-control
```

The [receiver report](parent-proposal.json) covers signed requests using a
disposable maintainer and the original archived receiver. The test checks
all 397 ordered statements, verifies the extra signed index against its
independent 7.8.0 encoding and rejects a swapped record. The 7.9.0 verifier
continues to reject 7.8.0 records.

The graph draft lacks a Testnet witness. Adding the archived Testnet result
alone still lacks standards evidence. For the final two transport controls
only, the test uses synthetic standards and capability values from the #8
fixture scenario. The receiver prepares both requests. Submission rejects
the compact form on artifact closure and the inline form on payload size.
Neither writes a candidate or changes the active workspace.

The new receiver tested in #48 cannot retroactively change these checks.
First upgrade still requires a publisher-supported path for the installed
receiver to verify the full distribution. No approval or promotion was
attempted. The synthetic distribution is unsuitable for release.

The receipt trace records only counts. The test compares every returned
identifier and position with the requested IDs. The 12-reference compact
request and an additional 45-reference control (one per distinct path
plus the index) both reached the archived head reader. Each retrieved
the correct head and all 221 ordered bundle parts in 23 batches.
Both received INCOMPLETE_RELEASE_ARTIFACT_CLOSURE. The 397-reference
request read all its inline receipts in 80 audit batches, then failed on
size before the head read. These observations rule out missing fixture
responses for the measured reads. They do not identify the exact failing
internal predicate.

### Promoted 1.51.0 control and detached asset sizing

Read `releaseProposals` through Prism GraphQL. [The promoted record](promoted-151.json)
retains only the candidate, revision, version, status, release digest and ordered inventory.
Call `prism_verify_countersign_closure` with that candidateUuid, first alone and then
with stagedArtifacts projected in order to artifactUuid, blake3, kind, path and tagSha256.
[Both responses](promoted-151-closure.json) say verified. Only the explicit inventory
closed, matching 53 of 53 on 7.8.0. The ID alone checked zero rows.

From build/dispatch-model with the #35 dc37ea01 control run
`node tests/promotion-shape.mjs /path/to/publisher-combined-view.json`.
Compare build/promotion-shape.json to [the recorded output](promotion-shape.json).
The offline test checks the archived observations, including all 7.7.0 emission tags
and admission seals, 32 asset references across 23 of 37 manifest paths, all 20
ordered 38,000-byte slices (short final slice) of work/bundle_v151.json and the final
head against the Wasm and exact archive. Six altered inventories fail. The archive
is 759,207 bytes. The 53-row array is 56,692 bytes.

For sizing only, move the 42 dc37ea01 asset bodies into 175 independently hashed
parts and reassemble them byte for byte. The reconstructed 8,350,588 bytes recover
the original SHA-256. Even with all assets detached, the measured representation
retains 2,220,700 Wasm base64 characters and totals 2,257,993 bytes. At historical
width it takes 60 kernel rows. Using historical field lengths these cost 64,301
bytes alone or 98,399 with just the old 32 asset rows, before the head. Modeling
all 175 asset rows and the head yields 254,613 bytes against an 87,040-byte limit.
These estimates use the old receipt layout and log index width. They neither
identify which check refused 122632bf nor establish an accepted bootstrap route.
No submission, vote, change to ADR 0008 or 0041 checks, or activation occurred.

### Controlled 7.8.0 receiver comparison (archive-sized subject)

From `build/dispatch-model`, run `node tests/parent-receiver-control.mjs` (pass `--write` to regenerate [parent-receiver-control.json](parent-receiver-control.json)). The standalone test boots the archived `1.51.0` (`7.8.0`) issuer and receiver from `work/bundle_v151.json` (`bac2b436…`, `759,207` bytes), stages all `53` records (`32` asset chunks matching `promoted-151.json`, `20` ordered `38,000`-byte kernel chunks, and `1` kernel head) in a fresh disposable in-memory Rekor ledger per permutation, attaches a real `7.8.0` `prism_verify_testnet` witness (`44` planted defects caught) plus synthetic standards/capability values (matching `tests/parent-proposal.mjs`), and records the exact Rekor HTTP read trace and queue readback.

| Permutation | Rows | Head pos | Payload / Envelope (B) | HTTP | Outcome | `postsDelta` | `releaseProposals` | Rekor read trace | `countersign_closure` (ID-only / explicit) |
| --- | ---: | ---: | ---: | ---: | --- | ---: | --- | --- | --- |
| `full-historical-head-last` | 53 | 52 | 58,691 / 78,491 | 200 | `ready_to_sign` | 1 | 1 (`ready_to_sign`) | 36 calls: 11 audit batches (53 IDs), 1 head index, 1 head GET, 20 chunk index, 2 closure batches (20 IDs) | 0 (`allClosed: false`) / 53 (`allClosed: true`) |
| `full-head-first` | 53 | 0 | 58,691 / 78,491 | 200 | `ready_to_sign` | 1 | 1 (`ready_to_sign`) | Identical 36 calls (13 retrieve batches / 73 IDs, 1 GET, 21 index) | 0 (`allClosed: false`) / 53 (`allClosed: true`) |
| `compact-references-head-first` | 26 | 0 | 30,635 / 41,083 | 400 | `-32002 INCOMPLETE_RELEASE_ARTIFACT_CLOSURE` | 0 | 0 | 30 calls: 6 audit batches (26 IDs), 1 head index, 1 head GET, 20 chunk index, 2 closure batches (20 IDs) | — |

Active `workspace.revision` remained unchanged in all three permutations. Head ordering (`52` vs `0`) and missing ledger reads are both ruled out: the installed `7.8.0` receiver accepts full inline inventories under the `87,040`-byte limit in either head order (`53/53` explicit closure) and rejects compact references with `-32002 INCOMPLETE_RELEASE_ARTIFACT_CLOSURE` even after completing all `30` Rekor audit, head, and kernel-chunk reads. Disposable ledger and synthetic standards/capability witness only; no live submission, publisher pin change, policy change, or rollout authorization.

#### Isolating inline inventory differences

Run `node tests/parent-receiver-control.mjs --isolate --write` from
build/dispatch-model. It repeats the original controls and runs six more
on separate disposable ledgers, each with all 53 original records staged
and the head first. The [results](parent-inline-controls.json) pin the
request sizes, read counts, queue outcomes and closure counts.

| Difference from the full head-first control | Inline | Result |
| --- | ---: | --- |
| Added index | 54 | Queued |
| One asset reference omitted | 52 | Queued |
| One kernel reference omitted | 52 | Refused |
| Two kernel references exchanged | 53 | Queued |
| First part per asset path | 44 | Queued |
| First kernel part only | 34 | Refused |

Each case read one head and all 20 kernel parts. Both refusals recorded
INCOMPLETE_RELEASE_ARTIFACT_CLOSURE and zero writes. In the queued cases,
explicit closure counted exactly the supplied rows. It cannot establish
independent completeness. The release verifier must still match every
expected part in order. These observations apply only to the archived
7.8.0 receiver and synthetic witness control. No active revision changed,
and the checks do not establish a supported production submission.

#### Detached inventory on the archived receiver

From build/dispatch-model, with LEXICAL pointing at #8's 4931d293 image, run

```sh
node tests/parent-receiver-control.mjs "$LEXICAL" --detached --write
```

[The disposable test](parent-detached.json) first tries the actual runtime
declaration, standards witness and capability transcript individually.
All three fail admission with zero writes. To measure transport separately,
the test uses historical copies of just those three files, a synthetic
witness and disposable keys. The resulting 8dd11c33 fixture is ineligible
for release. The head emitted by 7.8.0 says 1.51.0, even though the
proposal targets 1.52.0.

The fixture has 175 asset parts, 61 parts of a 2,282,441-byte detached
archive and one head. A separate signed 19,866-byte index holds all 237
ordered IDs and SHA-256 digests of the image and canonical receipt list.
The inline list includes the head, every kernel part, all parts of the
nine required models and the index. The 79,042-byte signed payload leaves
7,998 bytes under the 87,040-byte payload limit. The encoded envelope is
105,627 bytes. The receiver queued one candidate with no revision change.
Explicit closure counts only the 72 inline records. ID-only closure counts
zero. Neither proves availability of the remaining 166 records.

Independent review uses the full receipt list as well as the index. It
checks each signed statement, ID, admission seal, part and head, reassembles
the archive and all 42 assets, and requires exact fixture bytes. A missing
off-list entry and a pair of exchanged off-list entries both fail review.

The archived resolver ignores staged predicates. Even a synthetic active
head alone leaves the kernel unavailable. A separate in-memory control
adds disposable signed active predicates for all referenced chunks, after
which the unmodified archived resolver loads the kernel and all 42 assets
without IPFS. The index itself cannot activate chunks. Whether a governed
promotion can supply active records for every off-list entry remains open.
No votes, live writes or publisher changes were made.

The same test calls prepareArtifactCountersignStatement on the disposable
candidate before the resolver controls. The head, an inline model and the
index return 200. Their unsigned statements preserve the staged predicate
bodies, change the predicate types to active and have matching DSSE
pre-authentication encoding. An indexed off-list asset returns HTTP 404
with -32004 Not pinned. The ledger size stays constant. This rules out
using that index alone to obtain the required countersign statements on
7.8.0. The positive resolver fixture is independent of this refusal.

#### Separate asset proposals before the head

Run `node tests/parent-receiver-control.mjs "$LEXICAL" --detached --batches --write`.
The [batch control](parent-batches.json) uses the same ineligible 8dd11c33
fixture and no active predicates. It derives every kernel reference from
the detached archive and supplies version and targetVersion to the archived
MCP assemble_kernel_bundle action. That head declares 1.52.0.

| Proposal in queue order | Receipts | Payload bytes |
| --- | ---: | ---: |
| Assets only | 60 | 67,564 |
| Assets only | 60 | 66,385 |
| Assets only | 46 | 51,068 |
| Head, kernel, required assets and index | 72 | 79,042 |

All four reached ready_to_sign against one unchanged workspace. After the
last proposal entered the queue, the receiver prepared an unsigned active
statement for each of 238 distinct records under its own proposal. Every
tag, predicate body and DSSE pre-authentication encoding matched. The first
off-list asset still returned Not pinned under the final proposal. The
resolver saw no active replacement. No votes, countersignatures or active
records were added.

This demonstrates concurrent queueing and eligibility only. A promotion
could advance the base revision and invalidate the next proposal. Neither
sequential promotion nor the safety of changing shared asset paths on the
running parent is established by these checks.

#### First stale parent in the archived queue

Run `node tests/parent-receiver-control.mjs "$LEXICAL" --detached --batches --cutover --write`
to repeat the [fixture mutation sequence](parent-cutover.json). This control
uses the actual archived countersign, approval and deployment mutations with
an ephemeral fixture identity and disposable in-memory ledger. It never
inserts an active record directly.

Each proposal reached ready_to_sign at submission. After all four were
queued, the first three displayed superseded while their expected revisions
still matched the workspace. The archived mutations nevertheless accepted
all 60 countersigns on the first batch and its approval. The first proposal
then displayed approved_ready_to_promote. Only promotion changed the
workspace from 1.51.0 at 391ff139 to 1.52.0 at a15018eb. All three
remaining proposals still named 391ff139 and were stale. The test stopped
before any further countersign. It establishes no head cutover timing.

At each checkpoint a cold archived resolver found no active kernel and the
fixture continued serving 96567226. All 40 fixture asset digests matched
the baseline, including the disposable directory. The recorded aggregate
excludes that randomized directory. These results rule out executing the
four original candidates sequentially against one parent on this receiver.

#### Early activation in a fresh proposal chain

**This sequence is unsafe for stable deployment.** Run the offline regression
with `node tests/parent-receiver-control.mjs "$LEXICAL" --detached --chain --write`.
It uses only the archived receiver, disposable credentials and in-memory
ledger. The historical document substitutions and synthetic witness make
the subject ineligible for release. No resolver entries are injected.

The [17 cold resolver observations](parent-chain.json) cover distinct
proposals for 1.51.1, 1.51.2, 1.51.3 and 1.52.0. Each preparation rereads
the current revision and regenerates its Testnet witness. All previously
countersigned references are verified after each promotion, reaching 238.
All interim proposals retain the archived serving kernel and 40 fixture
asset digests. The archive checksum excludes the randomized directory.

| Final checkpoint | Workspace | Status | Cold resolver |
| --- | --- | --- | --- |
| Before head countersign | 1.51.3 | ready_to_sign | 96567226, 40 assets |
| After head countersign | 1.51.3 | ready_to_sign | 78614c1c, 42 assets |
| After approval | 1.51.3 | approved_ready_to_promote | 78614c1c, 42 assets |
| After promotion | 1.52.0 | promoted | 78614c1c, 42 assets |

All 42 resolved assets matched the detached fixture. The cold resolver
switched on the countersign alone, while the archived control plane still
reported the old revision. An approval check at promotion time would be
too late for this receiver. The regression records the early switch and
explicitly sets eligibleForStable to false. It does not authorize any
intermediate release, head countersign or change to stable.

#### Publisher preflight and the live enforcement gap

The first enforcement point is the already installed worker. In
work/live_artifacts__edge-translator-shim.js its fetch handler calls
resolveEdgeKernel at line 1151. The resolver returns cached selections at
line 761 and searches active heads at lines 794–835. Authentication of the
current deployment route must precede both the cache and mutable lookup.
A guard loaded from the proposed image cannot protect that selection.

The separate [preflight](../../build/dispatch-model/verifier/serving-gate.mjs)
uses independently trusted route and review inputs. It matches the exact
candidate, parent, version, revision, release identifier and staged inventory.
It verifies queue signatures, distinct approval and promotion before returning
a copy of the reviewed, materialized image. A pinned archive route selects
the recovery image without resolving a replacement head. The publisher must
control the current route and prevent replay of obsolete route settings.
This adapter does not supply that trusted state or proof of live enforcement.

```sh
node tests/parent-receiver-control.mjs "$LEXICAL" --detached --chain --guard --write
node tests/parent-receiver-control.mjs "$LEXICAL" --detached --chain --require-safe
```

Run `node tests/cutover-observations.mjs` to replay the recorded early
switch and a constructed ordering control. The control is local test data.
The safety check compares the queued, pre-head, post-head, approved and
promoted observations against the initial archive and the submitted image.
It checks version, revision, kernel, asset count and the asset map digest.
It uses distinct disposable identities and never replaces the historical
failure record. Passing this check alone cannot authorize deployment.

The second command above must fail on the unmodified archived resolver with
`Serving changed before promotion`. The [first control](serving-gate.json)
uses two disposable identities and real archived queue statements. Six
fresh loads decode the selected image, compile its kernel and run MCP
tools/list. The fully materialized archive 4149d5e0 stays selected through
approval, 8dd11c33 opens only after promotion, and an explicit fixture
rollback route restores 4149d5e0. Eleven substitution or omission checks
fail. This is an offline comparison, with synthetic evidence and no
publisher route changes. Live activation remains blocked.

## Publisher entry cutover and rollback

Use the publisher entry from #35 at 5121876. BRIDGE is its absolute
build/dispatch-model directory. The historical resolver still fails
--require-safe. This test runs that negative control and separately verifies
the publisher entry from a temporary route and signed queue snapshot.
Only the disposable controller replaces this snapshot, by atomic rename.

```sh
node tests/cutover-observations.mjs
CHROMIUM=/usr/bin/chromium node tests/parent-receiver-control.mjs "$LEXICAL" --detached --chain --guard --publisher-entry "$BRIDGE" --publisher-browser
```

Warm and cold requests passed the same five-phase promotion-order verifier.
The entry audited the actual kernel and every loaded asset on both the
index and tools/list responses. Queue version and revision came from SCM.
The historical fixture finds 40 assets by filename. The independently pinned
recovery image has 41, including /artifacts/uor_admission_v2.rs from the
versioned source archive. The test proves the exact difference and then
checks the complete recovery inventory. The promoted image has 42 assets.

| Fresh Chromium 156.0.8078.79 session | Installation | Static paths checked | MCP tools |
|---|---|---:|---:|
| After disposable promotion | 8dd11c33 | 36 | 29 |
| After rollback | 4149d5e0 | 35 | 29 |

The browser fetched every non-dynamic asset and computed SHA-256 over the
response bytes. Rollback also reproduced the full original loaded asset map
and kernel. Missing authorization, a revoked promotion and a route switch
during startup all failed closed. This exercise uses fixture keys, synthetic
evidence and local requests only. Production still requires publisher-owned
state, protection against replay and independent live verification.

## Unsigned preparation and queue readback

Use #34 d030340 and #35 eebdfaf for RELEASE and BRIDGE, each pointing
to build/dispatch-model. Inspect the independently selected generation
and exercise its full-size archived 1.51.0 receiver from this directory.

```sh
pin=1b420669d0d602fe533d1515da5f2928326242d7d111b4acdd91254b98e9f7ef
image="$RELEASE/build/owner-fixed.json"
node verifier/stable-command.mjs inspect "$pin" "$RELEASE" "$image" "$RELEASE/build/owner-fixed-capability-transcript-report.json"
node tests/parent-readback.mjs "$BRIDGE" --selected "$image" "$pin" --require-complete
```

[Inspection](owner-preparation.json) reported refused ranks 28, 30 and
32. [The isolated receiver](parent-staging-1b420669.json) accepted 394
of 397 records including all 220 bundle parts. The runtime declaration
and both pending evidence bodies were refused. The complete inventory
check exited unsuccessfully as intended. No unsigned request was created.
The MCP head carries 1.52.0. The GraphQL 1.51.0 head cannot substitute.

For a passing subject use a trusted private operator module. Its default
export provides releaseRoot, bridge, the #34 reviewInputs object, sealed
directory and detached envelope path. It also supplies read-only calls.

| Call | Return |
| --- | --- |
| readRehearsal(finalSha256) | Independent recovery history with auditEntries, auditHeadDigest, parentRevision, finalBundleSha256, restoredBundleSha256, inventorySha256 and kernelSha256 |
| readReceipts(finalSha256) | #30 ordered publisher receipts, head first, with artifactUuid and signed envelope |
| readParent() | Fresh live version, revision, bundleSha256, kernelSha256 and directory under live, plus rollback Buffer |
| readRetainedParent(parentSha256) | Pre-activation parent snapshot bytes (`snapshotBytes`, canonical `prism.stable.pre-activation-parent.v1` pinned by `parentSha256`) and `rollback` Buffer for post-activation `compare` replay |
| readActivated() | Fresh post-activation `browser` and `mcp` session views (each carrying `session`, `version`, `revision`, `kernelSha256`, `bundleSha256`, and all 42 `assets`) |
| readQueue() | Signed candidate, candidateUuid, approval envelopes and any promotion envelope |

```sh
node verifier/stable-command.mjs prepare "$pin" "$OPERATOR" "$NEW_REQUEST" "$PARENT_SNAPSHOT"
node verifier/stable-command.mjs queue "$pin" "$OPERATOR" "$NEW_REQUEST"
node verifier/stable-command.mjs compare "$pin" "$OPERATOR" "$NEW_REQUEST" "$PARENT_PIN"
```

Both commands repeat #34 verification, isolate the archived receiver
replay, and verify the actual signed inventory separately. prepareStable
explicitly selects the parent contract. It never retries an invalid
receipt under a different controller. The concern derives from the
sealed bytes, source and verified review. Queue mode compares the exact
unsigned request bytes before checking the independent readback and the
operator's requiredApprovals. Neither command signs, sends or promotes.

### 7.9 kernel head manifest bindings

`inventory()` in `verifier/stable-release.mjs` now checks that the
reviewed bundle manifest carries non-empty `abi` and valid
`blake3:<64-hex>` `modelKappa` / `compressionModelKappa` values, and
requires the signed 7.9 kernel head predicate to match all three fields.
`parentInventory()` (the archived 1.51.0 contract) is unchanged.
`tests/stable-release.mjs` signs six negative heads with a valid
maintainer key (each field deleted or changed) and confirms `inventory()`
refuses all six.

### Receiver propagation through queue review, compact transport and post-activation verification

`verifier/stable-release.mjs` now propagates the explicit receiver
(`"1.51.0"` or default `"7.9.0"`) with zero fallback or implicit downgrade
across `prepareStable`, `inspectCandidate`, `reviewQueue`, `compactRows`,
`inspectCompactQueue`, `reviewCompactQueue`, and `compareStable`:

- `resolveReceiver()` accepts only `undefined` (default `"7.9.0"`),
  `"7.9.0"`, or `"1.51.0"`.
- `assertReceiverRows()` verifies every `emissionReceipt` matches the
  selected receiver (`7.8.0` / `1.51.0` vs `7.9.0` / `1.52.0`) without
  adding `receiver` into the Prism `uor.graph.delta-candidate.v1` predicate.
- `compareStable()` dispatches `inventoryFor(raw, receipts, directory, receiver)`
  and rejects any mismatched `staging.receiver`, switched receipt set, or
  mixed head/chunk receipt pair.
- `compactRows()` validates optional `transport.receiver` and dispatches
  `parentIndexReadback()` / `parentInventory()` for `"1.51.0"` while keeping
  the existing 4-argument `"7.9.0"` path unchanged.
- `verifier/stable-command.mjs` adds `parentSnapshot()`, `openParentSnapshot()`,
  `replayPrepared()`, `comparePrepared()`, `verifyActivated(config, pin, requestBytes, parentPin)`,
  and CLI mode `compare`. Pre-submission `prepare` and `queue` still call fresh
  `config.readParent()` and require `1.51.0`; `prepare` optionally writes the
  canonical `prism.stable.pre-activation-parent.v1` snapshot (`$PARENT_SNAPSHOT`)
  and prints `parentSha256`. Post-activation `compare` verifies that snapshot
  against the independently supplied `$PARENT_PIN` via
  `config.readRetainedParent(parentPin)`, never calls `config.readParent()`,
  requires fresh `config.readActivated()` `browser` and `mcp` views to have
  advanced beyond `1.51.0`, and calls
  `compareStable(..., { receipts, directory, receiver: "1.51.0" })`.

Local fixture tests in `tests/stable-release.mjs` (disposable keys, no
publisher writes) verified both `"7.9.0"` and `"1.51.0"` across full and
compact queues, 42-asset browser/MCP readbacks, switched/unsupported
receiver refusals, switched-receipt refusals, mixed head/chunk refusals
on both receivers, cross-receiver compact index/chunk refusals, and a
simulated `1.51.0` -> `1.52.0` live transition (confirming fresh `prepare`
fails after activation, `comparePrepared` succeeds with `readParentCalls === 0`,
and wrong/missing pins, non-canonical or `1.52.0` snapshots, tampered rollback
or request bytes, un-advanced `1.51.0` views, altered `/index.html`, and
`7.9` receipts on `1.51.0` all fail closed).
`.github/acceptance.test.mjs` passed 13/13.

## Routed workspace rehearsal

Use the routed headers image from the
[workspace reproduction steps](https://github.com/afflom/prism-console/blob/10c5d2431f495c47a72cb59f61e7f63c8f12799a/docs/evidence/authority-sites.md#private-reads-and-delegated-verification-in-the-effect-model)
and the 197b975a contributor build as the stale interface control.
From build/dispatch-model run

```sh
node tests/stable-release.mjs "$BRIDGE/build/routed-headers.json" build/handoff-files-child.json
```

For `6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9` the verifier checked
175 asset parts, 220 distribution parts and a separate kernel head.
All signatures and receipt IDs were disposable. Both altered head
reference lists, the stale interface, incomplete controller and missing
snapshot part failed. The full staged inventory took 437,382 bytes.
Its compact representation used one inventory part with 33,190 bytes
and 12 inline records. The isolated rollback reproduced parent
`4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01`.

The 1.51.0 receiver verified full and compact inventories against
the routed build, rejected mixed receipts and compared 42 assets. The
transition exercise passed with the pre-activation parent pinned. That
exercise substitutes two fixture evidence documents and a simulated
admission response. It gives no release approval to the routed image.
No staging, submission, promotion or rollback occurred on the publisher.

## Offline review of the preview and browsing builds

Use separate images from #8, generated by the
[live preview](https://github.com/afflom/prism-console/blob/700889c/docs/evidence/live-version-review.md#preview-after-a-graph-promotion)
and [browsing](https://github.com/afflom/prism-console/blob/06738e0/docs/evidence/browsing.md)
recipes. The stale interface control is the original 197b975a child.
From build/dispatch-model on this branch run

```sh
node tests/stable-release.mjs "$BRIDGE/build/live-preview.json" build/handoff-files-child.json
node tests/stable-release.mjs "$BRIDGE/build/browsing-paths.json" build/handoff-files-child.json
```

| Image | Controller parts | All asset parts | Distribution parts | Records including head | Full inventory bytes | Compact index bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| b3b26e96 | 9 | 176 | 220 | 397 | 438,508 | 33,273 |
| a31e6353 | 10 | 177 | 220 | 398 | 439,577 | 33,356 |

Each SHA-256 selects an exact expected partition. The test removes
each controller part in turn from the signed 7.9.0 inventory. All 19
omissions were rejected. Each compact fixture used one index part,
12 inline rows and a 15,994-byte proposal payload.

These sizes describe the offline verifier. A compact readback alone
does not prove the installed receiver can accept the submission or
countersign every referenced asset. See the [archived receiver
controls](#first-upgrade-from-archived-1510). The transition fixture
uses synthetic evidence and admission. No publisher write or release
authorization occurred.

The 1.51.0 receiver checks passed for both full and compact readbacks,
rejected mixed receipts and compared all 42 assets. Both simulations
verified the 1.51.0 to 1.52.0 transition against the retained parent
and recovered the archived bytes with SHA-256
`4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01`.

## First refusal and the 1.51.0 inventory

Reproduce against the two inputs of the [installed worker comparison](https://github.com/afflom/prism-console/blob/8a13b6f/docs/evidence/installed-successor-check.md).
Use the same local prerequisites as the preceding rehearsal. Set INPUTS to
the build directory containing the two exact distributions on #34.

```sh
node tests/stable-release.mjs "$INPUTS/installed-successor.json"
node tests/stable-release.mjs "$INPUTS/combined-live.json"
```

| Image | Asset parts | Distribution parts | Full rows including head | Runtime row index | Compact row index |
|---|---:|---:|---:|---:|---:|
| 821b46ac | 176 | 221 | 398 | 98 | 4 |
| 6d0bb02f | 176 | 219 | 396 | 97 | 4 |

Indices start at zero with the head. The 1.51.0 simulation recomputed
the same 4,205-byte runtime declaration, BLAKE3 and chunk tag as #34.
In each rehearsal, removing just that receipt failed the full comparison
and the compact ledger lookup. The 12 inline rows include the same
declaration after the head, one index part and two standards rows.
A complete synthetic inventory passed both comparisons, checked all
42 assets and refused mixed receiver receipts.

The installed worker stopped at rank 30 while staging that declaration,
before any inventory submission. It produced no receipt for the runtime
row. Changing the transport cannot supply that missing receipt. A real
1.51.0 submission also requires original controller 7.8.0 emissions and
seals. Neither simulation supplies publisher signatures.

## Compact first-upgrade transport and serving-gate pinning

`verifier/serving-gate.mjs` (`selectServingBytes`) now accepts an optional
`transport` object alongside explicit `route.receiver` and
`route.compactInventorySha256` (the SHA-256 of the canonical
`uor.release.staged-inventory.v1` transport document), leaving the
existing full-inventory path unchanged when `transport` is omitted:

- `route.mode === 'archive'` continues returning the pinned `1.51.0`
  recovery bytes without consulting mutable lookup or candidate state.
- When `transport` is supplied, `route.mode === 'reviewed'` checks the
  candidate digest before running `reviewCompactQueue`, requires verified
  promotion, matches `revision`, `inventorySha256`, `releaseKappa`,
  `compactInventorySha256`, and explicit `route.receiver`, and keeps
  existing `chunkManifest`, kernel digest, and single `kernel-head` checks.

`verifier/stable-command.mjs` (`comparePrepared` and CLI `queue` mode)
now supports an optional `config.readCompactTransport(bundleSha256, request)`
callback: when provided, it verifies the queue via `reviewCompactQueue`
under explicit `receiver: '1.51.0'`, confirms `selectServingBytes` keeps
`mode: 'archive'` pinned to the retained `1.51.0` rollback bytes, serves
the candidate only under `mode: 'reviewed'` with verified promotion and
exact `compactInventorySha256`, and refuses serving when `promotion` is
removed.

Verified offline in `tests/stable-release.mjs` (disposable signatures and
synthetic evidence only; no live signing or cutover, and preserving the
installed `7.8.0` receiver size, closure, and rank-30 findings above):

- Pre-promotion `mode: 'archive'` returns the exact `1.51.0` rollback
  bytes while `mode: 'reviewed'` refuses `Insufficient approvals` and
  `Promotion required before serving`.
- Post-promotion `mode: 'reviewed'` with `receiver: '1.51.0'` and
  `transport` returns the exact candidate bytes; `mode: 'archive'`
  restores the exact `1.51.0` rollback bytes.
- Refused `7` compact serving-gate negative controls (wrong
  `compactInventorySha256`, wrong `inventorySha256`, wrong `receiver`,
  missing mandatory receipt, tampered `transport.bytes`, wrong candidate
  bytes, revoked promotion) plus `2` `comparePrepared` transport refusals.
- `comparePrepared` with `readCompactTransport` passed the simulated
  `1.51.0 -> 1.52.0` transition with `readParentCalls === 0`,
  `transport: 'compact'`, `receiver: '1.51.0'`, `promotionVerified: true`,
  and all `42` assets matched.

## Issuer transport receiver comparison

From build/dispatch-model, with the original handoff-files-child.json
and the [combined issuer build](https://github.com/afflom/prism-console/blob/5a9de49/docs/evidence/issuer-pages.md)
available under build, run the existing offline test.

```sh
node tests/stable-release.mjs build/issuer-transport.json
```

For e78f20a3 the standalone receiver at 2f79947 and its integration
with 5a9de49, cc45597 and e17a307 produced identical staging inputs.
The test pins the SHA-256 of the ordered path, NUL, base64 payload
and newline for each of 395 parts. Those include 176 asset parts
(10 controller parts) and 219 distribution parts. The head brings
the full count to 396. The compact form carries 12 inline records.
Both require the runtime declaration at full index 97 and compact
index 4. Removing the corresponding receipt failed both checks.

The integrated run compared all 42 assets, rejected mixed receiver
receipts and restored the archived 1.51.0 distribution. The activation
and serving checks used a separate copy with two fixture evidence
documents, temporary signatures and a simulated promotion. Seven
serving and two activation counterexamples failed as expected.
The [installed worker](https://github.com/afflom/prism-console/blob/18f0af4/docs/evidence/installed-successor-check.md#issuer-transport-staging)
refused the actual runtime declaration after 96 writes. No proposal,
approval or change to stable resulted from this rehearsal.

## Shared browser receiver comparison

Run from build/dispatch-model with the contributor build available.
The [browser fixture](https://github.com/afflom/prism-console/blob/aa3f211/docs/evidence/browser-journeys.md#shared-browser-installation-and-provider-checks)
in #27 restores build/shared-browser.json from the tracked seed. Copy
that file to the same location on this branch or use the integrated tree.

```sh
node tests/stable-release.mjs build/shared-browser.json
```

Both the standalone receiver and the combination with #8 at 840ed7e,
#27 at aa3f211 and #34 at c18dc20 produced the following stream. The test
pins SHA-256 over the ordered concatenation of each path, NUL, base64
payload and newline. The digest covers chunks only. It excludes the
version-specific head and disposable signatures.

| 51a56416 distribution | Observed |
| --- | --- |
| Ordered chunk digest | `ea605e315128f210c02b5dc4278cce5e7279d1d16592c81bc615e31adf977b88` |
| Asset parts | 176 including 10 controller parts |
| Distribution parts | 220 |
| Full inventory | 397 entries including the head |
| Compact inventory | 12 inline entries |
| Runtime declaration index | 98 full, 4 compact |

Independent comparison against the browser handoff plan matched the
path and payload of all 396 chunks on 51a56416. The b2414887 installation
also had 396 chunks and matched its own plan. Its digest was
`001f3c1910cd21e6a8a888ff45e749ddc7505ee95234570cace7aff0a513641c`.
The [independent J-29 replay](https://github.com/afflom/prism-console/blob/448989e/build/dispatch-model/tests/operator-stage-inputs.mjs)
also matched all 396 paths and payloads for the four-edit successor and
the title-only control. Each stream had its own distinct digest. A separate
negative run changing only the final payload failed at zero-based index
395 even though the stream length stayed the same.

Both receiver formats refused removal of the runtime declaration.
[The installed replay](https://github.com/afflom/prism-console/blob/618959a/docs/evidence/installed-successor-check.md#shared-browser-staging)
retained 97 writes and refused that declaration before any further write.
The offline receiver checked all 42 assets and restored the archived
1.51.0 bytes with SHA-256
`4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01`.
The activation and serving tests used a separate fixture with disposable
signatures and simulated promotion. Seven serving controls and two
activation controls failed as expected. No publisher approval or change
to stable resulted from these checks.

## Combined browser receiver comparison

Build [the combined parent](https://github.com/afflom/prism-console/blob/caf0876/docs/evidence/combined-browser.md)
from #8 at f6c6880. With the contributor build available on this branch,
run from build/dispatch-model using the absolute path of that build.

```sh
node tests/stable-release.mjs "$BRIDGE/build/combined-browser.json"
```

The exact input is 7,996,987 bytes with SHA-256
`72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800`.
The browser plan from #27 c732026 matched each receiver path, payload,
tag and BLAKE3 value. The 211 bundle parts reconstructed the original
input. The ordered stream SHA-256 using the convention above is
`fd56a4b79c3c1a184dee26ea387fc7da4f600203cde4e145b4599ae9c6b88dd6`.

| Receiver input | Combined parent | Earlier 51a56416 |
| --- | ---: | ---: |
| Asset parts, including 10 controller parts | 171 | 176 |
| Bundle parts | 211 | 220 |
| Full records including the head | 383 | 397 |
| Compact inline entries | 12 | 12 |

The disposable receiver checked all 42 assets and rejected missing
runtime declarations at full index 98 and compact index 4. The local
rollback restored the archived 1.51.0 bytes with SHA-256
`4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01`.
Activation and serving checks use a separate admitted fixture. This run
does not approve the combined parent or modify stable.

## Live unsigned head for the combined reader and signing image

On 23 December 2026 the installed 1.51.0 publisher returned a
[1.52.0 kernel head](reader-signing-head.json) for the unbound
[combined build](https://github.com/afflom/prism-console/blob/56533ac/docs/evidence/signing-flows.md#combine-signing-with-the-media-reader).
The live parent revision, executable and policy pin matched before and
after assembly. The complete statement and DSSE signing input matched
the 7.8.0 receiver byte for byte, including the ordered references to all
213 bundle parts. The test rejected seven altered responses. No signature,
staging request, submission or deployment went to the live publisher.

For a repeatable comparison, set BRIDGE to the absolute dispatch-model
directory of main at ff61172c and IMAGE to the absolute image path. Run
from this branch’s build/dispatch-model with dependencies installed.
The first command sends public hashes and metadata to the publisher.
The second uses the archived receiver and an in-memory ledger only.

```sh
pin=d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0
node tests/parent-head.mjs "$BRIDGE" "$IMAGE" "$pin" --live
node tests/parent-readback.mjs "$BRIDGE" --selected "$IMAGE" "$pin"
```

The readback verified 384 of 387 disposable records and exited with
status 1. The receiver refused the runtime declaration at index 99,
the pending standards witness at 172 and the pending capability
transcript at 173. The inventory digest remained null. The browser’s
archived GraphQL preparation returned 1.51.0 for the same request.

An unsigned head cannot be promoted or used as a staging receipt. After
the runtime declaration and evidence change, use the new distribution
and independently selected digest for both checks. The bundle references
change even when the kernel code stays the same.

## Live unsigned head with the 1.52.0 runtime declaration

On 23 December 2026 the installed 1.51.0 publisher assembled the
[unsigned head](declared-runtime-head.json) for the image built from
main at 4bea3f5e. The archived receiver calculation matched the complete
statement, payload, signing input and ordered references to all 217
distribution parts. The live revision, executable and policy matched
on both reads. Seven altered responses failed review.

Use this branch’s dispatch-model directory, BRIDGE from main at
4bea3f5e and IMAGE pointing to the original declared distribution.

```sh
pin=b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909
node tests/parent-head.mjs "$BRIDGE" "$IMAGE" "$pin" --live
```

The 394 rows describe the expected inventory. No rows were posted
or signed. The two pending evidence assets still need replacement.
Recompute the head on the final bytes before checking staging receipts.

## Live head and rollback for the measured evidence pair

On 23 December 2026 the [live unsigned head](measured-runtime-head.json)
for 497f1c97 matched the archived 1.51.0 receiver. The parent remained
daafc388. The evidence pair changed the signing input and raised the
bundle count from 217 to 218. Seven changed responses failed.

I reconstructed the distribution from the unsigned runtime and the
[two recorded evidence bodies](https://github.com/afflom/prism-console/tree/f2a19d7d/docs/evidence/declared-runtime).
Use BRIDGE from 4bea3f5e, EVIDENCE from f2a19d7d, both absolute
dispatch-model paths, and the original 197b975a stale input. Run from
this branch’s dispatch-model. Only the last command contacts Prism.
It sends public metadata and digests for unsigned assembly.

```sh
pin=497f1c9781a7f66a7b566245407a5fc517b415abafa6fa5fd2dfe070720a20fb
image=build/measured-runtime.json
node - "$BRIDGE/build/unsigned.json" "$EVIDENCE/../../docs/evidence/declared-runtime" "$image" "$pin" <<'JS'
const fs=require('node:fs'),assert=require('node:assert/strict');
const [source,dir,out,pin]=process.argv.slice(2);
const sha=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const raw=fs.readFileSync(source);
assert.equal(sha(raw),'b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909');
const bundle=JSON.parse(raw);
for(const name of ['standards-conformance-witness','capability-conformance-transcript']){
 bundle.assets['/artifacts/'+name+'.json'].bodyText=fs.readFileSync(dir+'/'+name+'.json','utf8');
}
const final=JSON.stringify(bundle);
assert.equal(sha(final),pin);
fs.writeFileSync(out,final,{flag:'wx',mode:0o600});
JS
node tests/stable-release.mjs "$image" build/handoff-files-child.json
node tests/parent-head.mjs "$BRIDGE" "$image" "$pin" --live
```

The offline run used disposable keys and checked 176 asset parts
(including all 12 manager parts), 218 bundle parts and the head.
It exercised both full and compact receipts, compared all 42 assets,
refused a stale part and missing receipts, simulated interruption,
activated the measured distribution in an isolated slot and restored
the complete 1.51.0 archive with SHA-256
`4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01`.
The separate transition test uses synthetic review data and replacement
evidence bodies. No publisher receipts, review signature, live queue
entry or authorization to deploy follow from this rehearsal.

## Submission of the measured distribution on 1.51.0

[Receiver report](measured-proposal.json) for the exact 497f1c97 image
above. After reproducing build/measured-runtime.json, use this branch
for both the 1.51.0 staging harness and the proposal review. From
build/dispatch-model run

```sh
node --max-old-space-size=2432 tests/parent-proposal.mjs "$PWD" --measured-runtime
```

The command uses disposable signing identities, an isolated queue and the
archived 1.51.0 controller. The fixture directory has its own revision.
The test verifies all 395 signed records, compares the ordered inventory
to 26d2c241 and checks the extra index separately. It exits successfully
only when the listed refusals are reproduced with zero candidate writes.

The concern now explicitly targets console-ui. Without that target the
archived receiver rejects preparation with UNKNOWN_TARGET_PRISM.
On 23 December 2026 live read-only prepareGraphDeltaStatement calls on
the graph operation alone reproduced the same refusal and accepted the
corrected operation. The live prism_verify_testnet call accepted both
variants. The graph check alone cannot establish installability.

The archived controller refused the concern alone for a missing Testnet
witness. Adding the actual parent probe result still lacked the standards
signal. With that result and the measured witness and transcript, the
following submissions reached the transport checks. These tests use
the full summary with the distribution digest.

| Inline references | Payload bytes | Result |
| --- | ---: | --- |
| 12 including index | 15,860 | Incomplete artifact closure |
| 45 including one per path | 51,932 | Incomplete artifact closure |
| 228 including only the head, nine required models and 218 kernel parts | 253,451 | Exceeds 87,040 bytes |
| All 395 | 438,529 | Exceeds 87,040 bytes |

Both compact submissions retrieved the correct head and 218 kernel
receipts in 22 batches. The receiver still required the kernel references
in the signed statement. Removing optional rows alone cannot make this
distribution fit. A smaller representation needs its own head and receipt
comparison, byte-exact recovery of the reviewed release and a verified
route that keeps the old image active until approval and promotion.
No live staging, signing, submission, promotion or deployment occurred.

## A handoff of the measured distribution that fits 1.51.0

[Report](measured-handoff.json) for the same exact 497f1c97 file. From
build/dispatch-model, with build/measured-runtime.json reproduced, run

```sh
node --max-old-space-size=4000 tests/parent-receiver-control.mjs --measured-runtime
```

The release is staged in its detached form. The head points to a
2,098,541-byte archive that names each of the 42 files by its ordered,
content-addressed parts. That gives 233 records: the head, 56 kernel parts
and 176 file parts. The concern, Testnet result, standards witness and
capability transcript are the measured ones. Nothing is substituted.
The 1.52.0 head comes from the parent's own assemble_kernel_bundle action.

| One proposal | Payload bytes | Result |
| --- | ---: | --- |
| 67: head, 56 kernel parts, 9 required models, signed index | 73,173 | ready_to_sign |
| All 233, with every optional row field removed | 207,668 | Exceeds 87,040 bytes |

The signed records and the index alone rebuild all 42 files and the exact
497f1c97 bytes. A missing or exchanged off-list record is refused. The
smallest row this receiver accepts is 876 bytes, so one proposal holds at
most 96 rows. The receiver will not prepare a countersign for the other
167 file parts (Not pinned), and the archived resolver needs them active.
One proposal therefore cannot carry this release by itself.

What does work is one release proposal with three companions that are
never approved or promoted. All four name the same 1.51.0 parent revision.

1. Submit 60, 60 and 47 file parts. Countersign each group while its
   proposal is the newest one. These records are inert until a head uses them.
2. Submit the 67-row release proposal and countersign everything in it
   except the head. Read all 232 active records back.
3. Approve and promote that proposal.
4. Countersign the head last.

| Checkpoint | Workspace | Cold archived resolver |
| --- | --- | --- |
| After each companion, and after step 2 | 1.51.0 | 1.51.0 archive, unchanged |
| Approved | 1.51.0 | 1.51.0 archive, unchanged |
| Promoted | 1.52.0 | 1.51.0 archive, unchanged |
| Head countersigned | 1.52.0 | 497f1c97, all 42 files |

The workspace changes once and there is no intermediate version. Leaving
the head for last also removes the early switch recorded in
[parent-chain.json](parent-chain.json), where the resolver moved before
approval.

Limits of this result:

- The receiver approves and promotes without a head record and does not
  ask for one. The full readback in step 2 is ours to enforce.
- Between promotion and the head record the workspace says 1.52.0 while
  1.51.0 is still served.
- One disposable identity signs everything. Approval quorum, the live
  ledger's timing and rollback after the head record were not tested.
- [Independent review of a detached release](#independent-review-of-a-detached-release)
  covers preparation and queue review in this form.
- No live staging, signing, submission, promotion or deployment occurred.

## Serving the measured release through the publisher entry

In build/dispatch-model, reproduce the measured runtime above, set CHROMIUM
to the browser executable and run

```sh
node --max-old-space-size=2270 tests/stable-release.mjs build/measured-runtime.json build/handoff-files-child.json --publisher-browser
```

With Node 22.23.2 and Chromium 141.0.7390.37, both fresh and reused
workers selected 4149d5e0 through simulated approval, 497f1c97 on
promotion and 4149d5e0 on rollback. We checked the installation header,
all 41 parent or 42 candidate asset hashes, 29 anonymous and 33 maintainer
MCP tool names and the draft action lists against the selected manifest.
Chromium read 35 parent or 36 candidate static routes at each phase.

This exercise feeds a disposable queue and keys directly to the publisher
entry. It tests serving independently of submission. It cannot establish
acceptance by the archived receiver, binding of this entry to the public
origin, a human vote or live rollback. The detached handoff experiment
above exercises a different path through the archived resolver.

## Separate proposer and maintainer on the archived receiver

Run from build/dispatch-model after reproducing the measured release.

```sh
node --max-old-space-size=2800 tests/parent-receiver-control.mjs --measured-runtime --split-signers
```

The second exercise uses a disposable operator for staging and submission
and a different maintainer for all active records, the vote and promotion.
The SCM signing query returned exactly 60, 60, 47 and 67 artifact IDs for
the respective proposals. The first operator countersign failed with
Authority required and left the ledger unchanged. All 232 non-head records
were verified using only the maintainer key before approval. After the head
was signed, trusting only the operator still produced the archive. Trusting
the maintainer delivered the measured 42 files. The single-proposal size
check at the start still uses the original fixture.

The test uses individual receiver actions. The 1.51.0 SCM button would
also approve and promote each supporting proposal, and countersigns the
head before approval. The [split signer result](measured-handoff-split.json)
cannot authorize that button sequence, a live vote or a release.

## Archive serving after detached activation

Use the measured 497f1c97 file above as build/measured-runtime.json.
From build/dispatch-model on Node 24.22.3 run the following offline.

```sh
node --max-old-space-size=4000 tests/parent-receiver-control.mjs --measured-runtime --split-signers --rollback
node tests/archive-preflight.mjs
```

The first command retains the 1.51.0 parent before the companion
proposals. After promotion and the last head countersign it verifies
all 233 active records against the signed staging records. It rebuilds
the exact measured distribution and compares its kernel and 42 asset
digests with a cold resolver.

The archived queue started at revision `391ff139`, while the measured
file names parent `daafc388`. Recovery verification against the captured
queue snapshot correctly failed with `STALE_PARENT_REVISION`. The slot
audit passes separately against the file's intended parent. Do not reuse
that audit as publisher evidence for the disposable ledger.

The isolated deployment slot recovers from an interrupted write, activates
the measured file and restores the original 1.51.0 archive with SHA-256
`4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01`.
A stale rollback, a second rollback, changed archive bytes and an edited
audit log fail. Two fresh publisher workers serve the restored index and
29 anonymous MCP tools. After warming, both return 503 when given the
wrong archive and resume only when the correct bytes return.

The disposable ledger stays at 1.52.0 and the queue is unchanged. A
cold resolver still selects the signed 1.52.0 head. The archive route
must remain in control for the restored installation to keep serving.
This rehearsal does not reverse a ledger promotion or establish that
the production publisher controls the route.

### Read-only check of the public archive route

Only the following command contacts the public origin. It makes two
anonymous GET requests and one anonymous MCP tools/list request.
It sends no signing request, follows no redirects and makes no writes.

```sh
node tests/archive-preflight.mjs --live
```

The check compares the exact index and manifest bytes, anonymous tool
names and workspace draft actions. It requires the pinned installation
digest and no-store on each response. The offline test rejected twelve
changes across the three routes.

On 23 December 2026 the live command exited 1. The index, manifest and
tool comparison matched, but none of the three responses carried the
expected installation header. The two GET responses also failed the
cache check. Even a match is a point-in-time observation. It cannot
establish continued pinning, authority to change the route or permission
to countersign the head.

### Detached SDK successor with distinct signers

The [SDK rehearsal](measured-sdk-handoff.json) uses the paired distribution
from [#34 at 5df6efd9](https://github.com/afflom/prism-console/blob/5df6efd9/docs/evidence/release-evidence.md#sdk-successor-on-the-declared-runtime).
Copy its measured-successor.json into build/dispatch-model/build and run
from build/dispatch-model with Node 24.22.3.

```sh
node tests/parent-receiver-control.mjs --measured-runtime --sdk-successor --split-signers --rollback
cmp build/measured-sdk-handoff.json ../../docs/evidence/measured-sdk-handoff.json
```

The receipt check uses the SDK measurement's anchor d4bb31ca. Both
the full 5b1bcc27 distribution and the fcd9b040 archive match the
[independent #27 calculation](https://github.com/afflom/prism-console/blob/da6b9ed9/docs/evidence/browser-journeys.md#paired-sdk-archive).
A 207,668-byte request for all 233 records exceeded the 87,040-byte
limit. A 67-row proposal fit in 73,173 bytes but left 167 records
outside the countersignable set. Three unpromoted groups of 60, 60 and
47 rows supplied those records. The maintainer verified 232 active
records before approval, promoted exactly one proposal and countersigned
the head last. Only then did a fresh resolver serve the SDK kernel and
all 42 matching files. The operator's countersign attempt failed and an
untrusted head kept the resolver on the archive.

This is an isolated rehearsal using disposable identities and the
archived 1.51.0 receiver. It supplies neither the pending browser review
nor an authorization for stable activation.

With rollback enabled, recovery restored the isolated 4149d5e0 slot and
29 anonymous tools. The fixture parent 391ff139 differs from the reviewed
daafc388 parent. The queue remained intact and a cold ledger resolver
still selected 1.52.0 kernel e6523360. This cannot certify publisher
rollback. Without rollback enabled the remaining report fields matched
exactly. Replaying 497f1c97 separately reproduced measured-handoff-split.json
byte for byte.

## Independent review of a detached release

`config.form: 'detached'` selects this form in stable-command.mjs. It needs
receiver 1.51.0 and is never inferred from the receipts. Without it, every
inline and compact check behaves as before.

- **Preparation** rebuilds all 233 staged statements from the reviewed file.
  The Testnet signal comes from the parent's own result (`readParentWitness`)
  and the conformance documents inside the file. The archived receiver refuses
  a request without that signal.
- **detachedProposals** in verifier/detached-review.mjs derives the four exact
  row lists. All four carry the same parent revision, target and operations,
  which name the file's digest.
- **inspectDetached** runs before anyone approves. It checks the release
  proposal and each companion against those lists, refuses a companion with an
  approval or a promotion, and reads back 233 active records: 232 staged
  records without the head, and the signed index.
- **reviewDetached** runs after promotion, and again once the head is active.

Staged and active issuers are separate. In this form an operator from the
publisher directory may stage and propose, as the receiver allows. Active
records, approval and promotion need a maintainer, and active records also
need a key in `config.resolverKeys`. Pin those keys from the resolver's own
trust record, not from the queue. The inline form still requires a maintainer
throughout.

```sh
node --max-old-space-size=4500 tests/parent-receiver-control.mjs --measured-runtime --review
node --max-old-space-size=4500 tests/stable-release.mjs build/measured-runtime.json build/handoff-files-child.json --detached
```

The first command reviews what the archived receiver itself records for
497f1c97. The four proposals took 69,962, 68,960, 53,722 and 76,513 bytes.
The [report](detached-review.json) lists 29 refused changes. The second runs
prepareStable and comparePrepared on the real parent revision `daafc388` with
a disposable queue, and refuses 10 more.

A delegated operator key cannot activate the parts. For a 1.52.0 proposal the
archived receiver answers OPERATOR_PATCH_VERSION_ONLY. It accepts that key
under a 1.51.1 proposal, but the resolver ignores the record when a maintainer
signs the head. The 167 parts need a maintainer's signatures, not a separate
approval or promotion for each companion.

These checks grant no authority to sign. They do not add a browser action for
this sequence, a live rollback or an approval quorum. No live staging,
signing, submission, promotion or deployment occurred.

### Serving a detached release

For a reviewed detached route, the publisher supplies `policy.detached` with the
companion queues (`companions`), active record map (`active`) and trusted resolver
key set (`resolverKeys`) from the same snapshot as the release queue. The
`openCutover` selector independently rechecks those records, including the active
head, on each selection. The command passes the snapshot it already compared.

The `tests/stable-release.mjs` run with `--detached` checks the promoted fixture
and refuses missing detached inputs, a missing companion, an approved companion,
an absent head and an untrusted resolver key. The retained archive remains
selectable without the new release's records. These checks use isolated signatures.
They do not attest to live activation.

### Prepare the four unsigned GraphQL requests

The full detached inventory remains the local review record. To also
prepare the individual groups for 1.51.0, supply a final output path.

```sh
node verifier/stable-command.mjs prepare "$pin" "$OPERATOR" "$NEW_REQUEST" "$PARENT_SNAPSHOT" "$GROUPS_FILE"
```

The private operator module provides `form: 'detached'`, the existing
`readCompactTransport(finalSha256, request)` and a read-only
`readGraphQL(query, variables)` returning the GraphQL result with
`data.prepareGraphDeltaStatement`. The command reconstructs each proposal
from the signed inventory and checks the response against its exact
operations, parent, version, summary and rows. It checks the ledger tag,
release identity, payload size, statement bytes and DSSE signing input.

The private output contains the query and an ordered list of groups with
variables and expected digests. Preserve field order when replaying the
variables. The first three groups contain only file parts and must never
be approved or promoted. Only the last group contains the release head.
Preparing all groups does not submit them or authorize signing. Use the
sequencing and active-record checks above for actual submission.

The archived `--measured-runtime --review` rehearsal compares all four
prepared payloads with the disposable ledger entries. Preparation made
no ledger writes and rejected seven changes. In a separate read-only
replay of 497f1c97 with the command's contributor runtime summary, the
serialized and reopened requests produced matching signing inputs for
60, 60, 47 and 67 records at 69,809, 68,807, 53,569 and 76,360 payload
bytes. The receiver requires fewer than 87,040 bytes. The rehearsal uses the
fixture parent and disposable keys. It does not establish live admission.

The command `node tests/parent-receiver-control.mjs --payload-limit`
compares the preparation check with the archived receiver on a 53-row
fixture. Both refused 87,041 and 87,040 bytes without a ledger write.
Both accepted 87,039 bytes, with one entry in the disposable queue.

## Signing from the 1.51.0 page

The 1.51.0 page cannot sign the companion file parts on their own. Its
manager-app.js has one countersign path, signAndPromoteProposal. Both SCM
buttons call it, and it always countersigns every row including the head,
approves and then promotes. The test runs that function unedited, after
checking the file against the archived bundle, with a disposable maintainer
on the archived receiver. Run from build/dispatch-model.

```sh
for order in companion release-first release-last; do
  node --max-old-space-size=4200 tests/parent-receiver-control.mjs --measured-runtime --review --button=$order
done
```

| Button pressed on | Result |
| --- | --- |
| The first companion | It is approved and promoted. The workspace says 1.52.0 for a release of 60 file parts, while browsers still get the 1.51.0 archive. |
| The release, companions not yet active | A fresh browser fails on a missing file as soon as the head is signed, before approval. Afterwards the page refuses every companion (Inadmissible), so it cannot repair this. |
| The release, companions already active | All 42 files are served in the end, but the switch happens at the head signature, before the approval exists. |

Approving the release also returns the last companion to ready_to_sign. Until
the promotion, the page offers to deploy it. Keep approval and promotion
together, and keep the page's buttons out of this handoff.

The receiver does support the order in the detached handoff through its
individual actions. Those need a signature from the maintainer's key, which
the page holds and uses only inside its fixed flows. The signing tool for
that order is still open. The [result](page-button.json) comes from the page's
function in Node with its network and key access replaced. No browser, live
queue or real key was used.

## Signing the detached release in #scm

publisher/signing-action.mjs adds one card to #scm on the 1.51.0 page. The
maintainer signs there with the key that page already holds. It is not
exported and there is no second key. The card calls the receiver's existing
actions only.

The operator first writes the plan from the request and groups prepared
above. It holds the exact digest of all 234 records the maintainer may sign.

```sh
node verifier/stable-command.mjs signing-plan "$pin" "$OPERATOR" "$REQUEST" "$GROUPS_FILE" "$SIGNING_PLAN"
```

1. The operator submits file group 1. The maintainer compares the release
   values on the card with the review, types the first 12 characters of the
   file digest and signs that group. Repeat for groups 2, 3 and the release.
   A group that a later one supersedes can still be finished.
2. When all 233 records without the head are read back from the ledger, run
   the `queue` review. It must pass before anyone approves.
3. The maintainer types the first 12 characters of the release digest. The
   card approves, promotes and signs the head, in that order, for one pinned
   proposal. Keep the page open until it says the version is switched on.

Before each write the card rebuilds the expected statement, compares it with
the receiver's payload and exact signing input, and refuses any difference.
It rereads the queue every ten records and before each decision. It stops on
a stale parent, a changed or repeated group, an approved file group, an
early head, another approved proposal, a superseded release and a proposer
who is also the signer. After an interruption it starts from the ledger and
the queue, never from memory, and signs only what is missing.

While the card is open it blocks the page's own Sign & Deploy buttons and
the Testnet patch button, which would break this order.

Run the offline exercise from build/dispatch-model. The second command needs
CHROMIUM set to the browser executable.

```sh
node --max-old-space-size=4500 tests/parent-receiver-control.mjs --measured-runtime --review --signing
node --max-old-space-size=4500 tests/parent-receiver-control.mjs --measured-runtime --review --signing --signing-browser
```

The [first run](signing-action.json) uses a stand-in for the page. It lost
the connection during group 1, after approval and after promotion, resumed
each time, and left one signature per record. The archived resolver stayed
on 1.51.0 until the head was signed. The independent review then accepted
the records.

The second command passed in Chromium 156.0.8078.79 on Node 22.23.2,
with the archived 1.51.0 receiver and measured 497f1c97 release. The test
opened the archived stylesheet to initialize disposable origin storage.
Chromium rejected the old setup URL because it returned an empty error
response. The real page blocked its normal signing controls, resumed the
first group at 20 of 60 after an interrupted countersign, and completed
all four groups. The archive still served before approval. After approval,
promotion and the head signature the resolver served the new release.
Chromium confirmed the disposable private key remained non-extractable.
The browser contacted only the in-memory receiver and ledger.

### Delivery on the existing origin

The key belongs to https://prism.uor.foundation, so the card has to be served
there. publisher/signing-route.mjs wraps the origin's request handler. While
a plan is open it adds one script tag, with an integrity digest, to the exact
archived index page and serves the action and plan at paths that contain
their digests. All other replies are unchanged. The page's current content
security policy already allows both the script and the ledger reads. Once
another version serves the index, nothing is added.

Whoever runs that origin has to deploy the wrapper before signing and remove
it afterwards. The release queue cannot deliver it, because #scm is part of
the version being replaced. The same access is needed to pin the archived
route for recovery, so do both in one change.

A person with two maintainer keys, the real ledger's timing and rate limits,
the signing-plan command with a real operator module and any live use are
not covered.

## Delegated operator on the 1.51.0 receiver

Run from build/dispatch-model with the measured 497f1c97 distribution above.

```sh
node tests/parent-receiver-control.mjs --measured-runtime --review --delegated
```

The direct certificate fixture in the separate proposer control does not
exercise agent registration. This replay registers a maintainer-signed
operator grant on the archived receiver with disposable keys. It checks
both identities through who_am_i. The issuer directory alone cannot verify
the staged agent signatures.

For a delegated stager the trusted publisher directory for the detached
handoff must include `stagingDelegation` before independent review. Its
`active` field is the current connected operator row read independently
from the owner's authenticated userAgents response. Its `receipt` contains
the matching delegation UUID as `artifactUuid` and the signed ledger
`envelope`. Read both from the publisher and ledger independently of the
candidate. Refresh the active row before submission. A missing or changed
grant requires fresh verification. The release evidence binds the directory
digest and preparation checks the parent directory against that snapshot.
This check covers the non-expiring operator grant used by the parent.
Activation, approval and promotion still require a maintainer certificate.

The offline control models the active row from the registration response
and receiver identity. It verifies all 233 staged records plus the index,
prepares groups of 60, 60, 47 and 67 and checks the 234-record signing
plan. Only the maintainer can be the signer, and the sole kernel head
comes last. The test submits only the first file
group to the in-memory ledger. It verifies the proposer on readback,
checks that the refused operator countersign adds no entry and that a
maintainer countersign adds one. It also checks rejection of disconnected,
revoked, mismatched and tampered credentials. No live owner projection,
release signatures or deployment are established by this replay.

### Read the current staging grant from the owner and ledger

The operator module can call `readStagingDirectory` from
`verifier/stable-release.mjs` with the current trusted Foundation directory.

```js
const directory = await readStagingDirectory(publisherDirectory, {
  agentKey,
  readOwner: (query, variables) => ownerSession.readGraphQL(query, variables),
  readLog: uuid => ledger.readEntryByUuid(uuid)
})
```

Use the configured operator's public key. The first reader returns the
GraphQL result from the owner's authenticated session. The second returns
the ledger response keyed by UUID. Supply the resulting directory to the
independent reviewer, then repeat both reads in `readParent` to compare
the fresh directory to the signed snapshot. A stale cached directory would
miss a disconnected or replaced agent. A historical identity in
`/proposals.json` cannot establish current Foundation maintainer authority.

The adapter checks a unique connected operator under the authenticated
maintainer, the exact ledger entry and its maintainer signature. It keeps
only the fields required for review. The delegated test above checks the
positive path and refusals for an agent session, absent or duplicate keys,
a disconnected agent and a missing ledger entry.

### Delegated Chromium signing on the common replay image

Use the common replay build from the browser journeys and the paired
documents from the release evidence. After preparing common-replay.json
and running `node tests/sdk-measurement-pair.mjs common-replay`, run from
build/dispatch-model with CHROMIUM set to the browser executable.

```sh
node --max-old-space-size=1850 tests/parent-receiver-control.mjs \
  --measured-runtime --review --delegated --signing --signing-browser \
  --image=measured-replay
```

The common replay run used Node 22.23.2 and Chromium 151.0.7922.34.
The input d5bd7593 with its paired documents produced 8,264,972 bytes,
SHA-256 269039eee0465f186fd760a1c17941febc425f64adc28a93b478ba329695b449.
All four submitted payloads were read back and verified under the registered
operator. In order, their sizes were 69,809, 68,807, 53,569 and 76,360
bytes. The maintainer resumed the first group after 20 of 60 signatures,
completed the other groups and approved the release. Before approval
the resolver still served the archive. After promotion and the head
signature, a cold resolver matched the reviewed kernel digest and all
42 asset paths and digests. The browser key remained non-extractable.

To exercise the separate J-29 successor, prepare its own measurement with
`node tests/sdk-measurement-pair.mjs replay-successor` and use
`--image=measured-replay-successor`. The runner pins each distribution
and its original review subject separately. The default measured-runtime
fixture remains available. All runs use the archived receiver, disposable
identities and in-memory ledger. They establish no live reviewer authority,
public deployment or stable release eligibility.

### Verify the temporary signing route

Use the same read-only archive check before enabling the signing route
and after removing it. While the publisher has the action installed,
run the following from build/dispatch-model with the independently
reviewed `signingPlanSha256` printed by `stable-command.mjs signing-plan`.

```sh
node tests/archive-preflight.mjs --live --signing "$SIGNING_PLAN_SHA256"
```

This mode makes five anonymous GET requests and one anonymous MCP
tools/list request. It compares both index paths to the archived HTML
plus the exact script tag, including integrity and both digest paths.
It checks the served action against the local reviewed module and the
plan against the supplied digest. It also checks the original manifest
and MCP contract. Never take the expected digest from the live page.
The default check continues to reject a modified archive page.

The offline run wraps the pinned publisher entry with an inert plan.
It verifies rejection of another plan digest and edits to each page,
the action and the plan, then verifies that removing the wrapper restores
the archived index and removes both signing resources. These observations
cover delivery only. They do not authorize signing or prove that the
public route is under the publisher's control.

### Select signing and serving together

Use `openReleasePublisher` from `publisher/release-entry.mjs` as the
publisher's Node fetch entry for this transition. It uses the same atomic
snapshot and serving verifier as `openCutover`. The publisher owns the
snapshot and supplies the plan bytes and independent digest. The plan
must come from the reviewed signing-plan command.

```js
import { bindSigningPlan, openReleasePublisher } from './publisher/release-entry.mjs'

const signing = bindSigningPlan(planBytes, signingPlanSha256)
let current = { ...pinnedArchiveSnapshot, signing }
const entry = openReleasePublisher({ origin, snapshot: () => current })
```

Serve requests through `entry.fetch(request)`. Bind the plan once per
worker and keep the same binding across requests. Keep the publisher's
private bindings outside the public release. Run the signing preflight
while the archived route is selected. On cancellation or rollback,
replace the snapshot with the pinned archive snapshot without `signing`.
On authorized activation, replace it with the reviewed route, signed queue
and matching identity bindings without `signing`. The normal serving
verifier still checks promotion and the selected bytes.

The signed page is available only on the pinned 1.51.0 archive. The
entry rejects mismatched plans and changed archive bytes. Replacement
invalidates the old URLs. A change during a signing resource read returns
503. On the reviewed route an old plan URL returns 404 even if a stale
binding remains. MCP requests go through the ordinary publisher entry.
The standalone HTML wrapper has no route state, so using it alone leaves
its static URLs accessible until the wrapper is removed.

The offline archive preflight passed on the release branch and with the
identity and browser branches integrated. It exercises a warm and a
fresh worker, cancellation in flight, plan replacement, a refused
unsigned switch and removal. This does not install a live worker.

### Rechecking the signing path after a build change

Inside `build/dispatch-model`, use the pending image, the corresponding
measurement report, the two-document distribution and independently
checked SHA-256 values in that order. Use a disposable browser profile.

```sh
node tests/parent-receiver-control.mjs --measured-runtime --review \
  --delegated --signing --signing-browser --pair \
  "$PENDING" "$REPORT" "$ATTACHED" "$PENDING_SHA256" "$ATTACHED_SHA256"
```

The input check rebuilds the component and verifies both attachments.
It takes the original review subject from the pending bytes. The signing
check compares every planned UUID with the staged inventory and index
and requires the sole kernel head last. The number of chunks can change
between builds. With the original declared and measured runtime files,
`node tests/measurement-input-review.mjs` reproduced the reviewed subject
and rejected nine invalid inputs. This is an offline control. It cannot
supply a reviewer seal or a live proposal.

### Publisher selection from a browser rehearsal

Add `--publisher-switch` before `--pair` in the Chromium command above.
The run uses the 1.51.0 installation reconstructed from the pinned
archive. Its original certificate list does not include the disposable
maintainer. The test checks this refusal and confirms that the isolated
receiver, which has the disposable directory, recognizes the same key.
The publisher serves the page, plan and action. The browser uses the
isolated receiver for signing over MCP throughout. No private user key,
publisher credential or live ledger is involved.

The test uses the resulting signed proposals, individual active records,
approval and promotion as inputs to the serving gate. It requires refusal
without the promotion, verifies the served kernel and asset map on warm
and fresh workers, checks the workspace and compiler actions through MCP,
retires both signing resources and restores the pinned 1.51.0 page.

This rehearsal cannot confirm the live operator binding or the key in
a particular browser. Check the installed signing page and current
maintainer session independently before a real handoff.

On 24 December 2026 the combined 57606c9f and 2a96458c tree passed
this check on ed65d835 and its measured distribution
`66784b21f0336dc37e9abe2e8d93a6cb406c8bb961bd5050a2bfc8694a5f4434`.
Chromium 151.0.7922.34 resumed after 20 signatures. The independent
gate checked all 235 records including the index and head. All 42 assets
and the kernel matched. The fresh MCP reply included rebuild_workspace
on prism_compile and save_revision, open_revision, build_revision,
preview_revision and run_testnet on prism_workspace_draft. This checks
discovery only. No public switch, live signature or enrollment occurred.

### Live check of the unsigned detached head

The [24 December 2026 observation](checkpoint-browser-detached-head.json)
uses the combined browser image 07fe94c2 before evidence attachment. The
1.51.0 receiver prepared the 1.52.0 head for a 2,100,845-byte archive
with 56 parts. Its descriptor, statement, payload and DSSE signing input
matched the independent calculation. The revision, serving executable
and policy matched the pinned parent before and after the call.

Run from build/dispatch-model with the reviewed image and its SHA-256.

```sh
node tests/parent-head.mjs . "$IMAGE" "$PIN" --live --detached
```

This checks the original 42 assets and derives the archive with their
ordered references before calling prism_compile. The command sends
hashes and metadata. The 234 local inventory rows include the head and
exclude the separate inventory index. No rows were staged. No signature,
proposal or promotion was requested. Repeat with the final distribution
after attachment because its file commitments change.

### Identity services on the signed publisher route

Use the combined #34 and #38 source tree, including #34's
`publisher/cutover.mjs` identity support. Add `--publisher-identity`
immediately after `--publisher-switch` and before `--pair` in the
delegated Chromium rehearsal. This mode uses two disposable issuer
keys, a temporary grant database and the matching operator snapshot.
The existing release verifier still selects the installation.

Without a promotion, the publisher must refuse the authorization
request. After the verified switch, both warm and cold publisher
instances must serve OpenID discovery, the two expected public issuer
keys and the consent page under the digest of the selected distribution.
Restoring the archived installation must remove both keys. No consent
is granted. The separate #34 identity tests exercise the peer protocol.

This run uses an isolated receiver and signing identities. It does not
access a live account or install the signing action at the public origin.

On 24 December 2026, Chromium 151.0.7922.34 completed this rehearsal
on the four-edit successor measured in #34 b3b75358. The pending
b49e4ad4 image and measured ce7fcacd copy came from the compact browser
f2d080a8. The signed groups contained 60, 60, 48 and 67 records.
Their payload sizes were 69,809, 68,807, 54,638 and 76,360 bytes.
The publisher verified the kernel and 42 assets, served both issuer
keys and the consent page on warm and fresh instances, removed the
signing plan and restored the archived keys on rollback. This result
covers the successor. Repeat with the installation selected for release.

With #34's measurement files in docs/evidence and the two locally
reproduced bundles, run from build/dispatch-model with CHROMIUM set.

```sh
node --max-old-space-size=1850 tests/parent-receiver-control.mjs \
  --measured-runtime --review --delegated --signing --signing-browser \
  --publisher-switch --publisher-identity --pair \
  build/compact-successor.json ../../docs/evidence/compact-successor-measurement.json \
  build/measured-compact-successor.json \
  b49e4ad42f19bc89592e61a5713138e23364fb35c174c02be70caad28fa61a03 \
  ce7fcacdb7e45a832418c19b08820582bdfae9b78de6a276bfdce91c2eca3469
```

### Account and graph requests after the signed switch

The private gateway and the reviewed serving route now use the same
GraphQL handler. With #34 at 20731052, the handler applies to a reviewed
installation even when the optional issuer is unavailable. The archive
keeps its original handler. The diagnostic test in #34 covers malformed
requests, unrecognized keys and a route change during dispatch.

The signed rehearsal exercises the real release entry. On the warm and
cold publisher instances it checks anonymous account refusal, then uses
the disposable maintainer's browser signing client to compare the exact
account and graph evaluation responses over HTTP GraphQL and MCP. It
checks the subject and the result of evaluating a concern with variables.
The test repeats these checks after withdrawing the issuer. It does not
apply the concern. The publisher still verifies the selected distribution
and the signed queue on each request.

Reproduce with the integrated #34 publisher files and the reviewed
inventory-browser input. Run from build/dispatch-model with CHROMIUM set.

```sh
node tests/sdk-measurement-pair.mjs inventory-browser
node --max-old-space-size=1850 tests/parent-receiver-control.mjs \
  --measured-runtime --review --delegated --signing --signing-browser \
  --publisher-switch --publisher-identity --pair \
  build/inventory-browser.json ../../docs/evidence/inventory-browser-measurement.json \
  build/measured-inventory-browser.json \
  f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90 \
  2a16d462dd7c1e0738f081516f68e9d0101f50c9d60407752078fa541e96526e
```

On 24 December 2026 the isolated Chromium 151.0.7922.34 rehearsal
passed on the measured 8,291,111-byte installation. It verified 235
records in groups of 60, 60, 48 and 67. The two account and graph checks
passed on both instances and after issuer withdrawal. Both instances
served the expected kernel and all 42 assets. Rollback restored the
archived index and removed the temporary signing route and issuer keys.

This uses a private ledger and disposable identities. No public holder
session, production signature or deployment is represented by this run.

### Offline shell on the reviewed route

Run the signed queue test from build/dispatch-model with #34 at e5be4969
or its integrated equivalent, CHROMIUM set and the original 197b975a
handoff image available for the stale-input check.

```sh
node tests/sdk-measurement-pair.mjs inventory-browser
node tests/stable-release.mjs build/measured-inventory-browser.json \
  build/handoff-files-child.json --publisher-browser
```

This exercise uses a disconnected ledger and disposable signatures.
The measured image is `2a16d462dd7c1e0738f081516f68e9d0101f50c9d60407752078fa541e96526e`.
It has 13 controller chunks among 177 asset chunks, 219 bundle chunks
and a final kernel head. The browser test selects the original review
subject from the measured distribution digest. Anonymous shell GETs
failed on the former serving route at 7d5eb28e because it sent no-store.

On 24 December 2026 the reviewed route at e5be4969 served the exact
seven URLs from the installed service worker with public, max-age=0.
The test compared bytes, content type and installation, checked the
embedded catalog media and excluded authenticated, cookie, range, draft,
query, HEAD, service worker and manifest probes from the public cache.
The archive index and MCP replies retained no-store. A fresh Chromium
151.0.7922.34 process read 36 static paths on promotion and 35 after
rollback. Both sessions found 29 anonymous MCP tools. This checks
response policy and readback. The separate J-09 browser capture in #34
exercises the service worker itself.

### MCP namespace and OpenID discovery after promotion

The earlier issuer rehearsal checked for the two issuer keys on the
namespace endpoint. With identity enabled, that endpoint returned six
keys and lost its ETag. The existing J-25 verifier refused this response
on the reviewed installation. With identity disabled it passed.

With #34 at aec0d6c9, run the earlier inventory-browser rehearsal with
`--publisher-switch --publisher-identity`. The check now follows both
discovery documents. It matches the namespace response and BLAKE3 ETag
against the selected asset. The separate OpenID endpoint must serve
exactly the public issuer keys from the disposable model. Without signed
promotion both key endpoints must refuse service. Rolling back must
withdraw the issuer endpoint and restore the namespace keys.

On 24 December 2026 I independently ran #27's J-25 verifier on the
measured 2a16d462 installation with and without the issuer. Both
passed. I also exercised the identity checks with the full signed
queue fixture from `tests/stable-release.mjs`, including withheld
promotion, warm and cold instances, withdrawal and rollback. This
was a disconnected queue test. The earlier detached signing run
predates this change. No public key rotation or promotion occurred.

### Measured peer inventory, 24 December 2026

The [live unsigned preparation](peer-inventory-detached-head.json) covers
the 8,291,171-byte measurement from #34 at 08628c37. The 1.51.0 MCP
receiver returned the independently computed descriptor, signing input
and kernel head for that distribution. The stable parent and policy
matched before and after preparation. No public staging, signing,
submission or promotion occurred.

To reproduce the comparison with #38 at 7a7eafd9 and #34 at 08628c37
combined, start in build/dispatch-model with peer-inventory.json in build.

```sh
pending=ffe562d178a1f627a3ad20bb24015194af09de72ee5f09c3175ebf0a9d606cc9
measured=9f5b820cff07097bf2d9c7cc4a837716daaebf32b46ea2f031c83370f51cc782
node tests/sdk-measurement-pair.mjs peer-inventory
node tests/parent-head.mjs . build/measured-peer-inventory.json "$measured" --live --detached
node --max-old-space-size=4200 tests/parent-receiver-control.mjs \
  --measured-runtime --review --delegated --signing --signing-browser \
  --publisher-switch --publisher-identity --pair build/peer-inventory.json \
  ../../docs/evidence/peer-inventory-measurement.json \
  build/measured-peer-inventory.json "$pending" "$measured"
```

The last command runs offline with disposable identities and an isolated
ledger. Node 22.23.2 and Chromium 151.0.7922.34 verified 234 records
plus one index record. The operator submitted three file groups and one
release group in this rehearsal. Their respective counts were 60, 60,
48 and 67, with payloads of 69,809, 68,807, 54,638 and 76,360 bytes.
Only the release group carries the head.

The publisher refused the installation without a promotion. After
approval and activation, the test matched all 42 files and the kernel.
Warm and cold instances passed account, admission, consent and issuer
discovery checks. Rollback restored the archive and withdrew the issuer
and temporary signing route. This verifies the mechanism on measured
bytes. The retained installation, independent publisher review and
public queue still need their own receipts. Recheck the final digest
before staging.

### Queueing every group before opening SCM

With the same measured pair, repeat the receiver command above using
`--queued` in place of `--publisher-switch --publisher-identity`. This
tests the operator and maintainer handoff separately from route recovery.

On 24 December the archived receiver accepted the three file groups
first and the release last. Before Chromium opened SCM the three file
groups were superseded and only the release was ready to sign. The
reviewed signing card could still countersign their file records. It
continued after the browser interrupted the first group at 20 signatures.
No further operator submission was needed. The resolver kept serving
the archive through all four file steps. The approval, promotion and final
head signature switched it once. Cold readback matched 42 files and the
kernel. Use the reviewed card for this sequence. Keep the independent
queue review before final approval.

A separate run of `tests/parent-readback.mjs` with `--selected` and
`--require-complete`, as used in stable-command, verified 397 of 397
records for the full archive including 219 bundle parts, with no queue
change. That diagnostic inventory and the smaller detached transport
serve different purposes. Both exercises used disposable signers and
a private ledger. Repeat on the selected bytes after the consent fix.

### Browser evidence review signing action

For the `#34` detached evidence review envelope (`statement.json` +
binary `request.pae`), `verifier/evidence-signing-plan.mjs`,
`publisher/evidence-signing-action.mjs`, and
`publisher/evidence-signing-route.mjs` run alongside
`publisher/signing-action.mjs` without altering candidate bytes or
granting approval/publication authority. The action has zero imports
and the route serves ONLY `action.mjs` and the public-commitment
`plan.json` (13 pinned fields, no extra fields) under
`/evidence-signing/<action-sha>/<plan-sha>/` with SRI pinning on the
exact 1.51.0 HTML (`ef3aa270...`). Private `statement.json`,
`request.pae`, and envelope bytes are never mounted on or served by
the public route (anonymous `GET` returns `404` `no-store`); the active
maintainer selects local `statement.json` (and optional `request.pae`)
in-browser, where full 64-hex `statementSha256` and `paeSha256` digests
are verified before signing. It checks non-extractable Ed25519 custody
and read-only `{ whoAmI }` only (no generic `gql()`, no mutations, no
Rekor client), requires explicit review confirmation plus the 12-char
`statementSha256` prefix, signs exact binary DSSEv1 `request.pae`, and
downloads the private JSON envelope
`{payloadType,publicKeyRaw,payloadBase64,signatureBase64}` locally
without rendering it into the DOM or transmitting it.

`tests/evidence-signing-action.mjs` and
`tests/evidence-signing-browser.mjs` (disposable local custody and
in-memory `{ whoAmI }` verifier only; zero live signatures, credentials,
or publication) verify anonymous `404` refusal for `statement.json` and
`request.pae`, public-only `plan.json` contents, local file selection
(including missing-file, tampered-statement, and mismatched-PAE
refusals), `verifyEvidenceEnvelope` and `authenticateReview` (including
optional `--release-evidence` cross-check against `#34`), wrong custody
key and non-maintainer refusals, unchecked confirmations, wrong digest
prefixes, non-canonical statements, wrong predicate/scope/route
requests, zero outbound statement/PAE/envelope traffic, and preservation
of non-extractable custody.

#### Selecting evidence signing through `openReleasePublisher`

Use the same `openReleasePublisher` entry in `publisher/release-entry.mjs`
and the same active maintainer; do not introduce a separate host, route,
or approval step. Bind only the public-commitment plan bytes and their
independently verified SHA-256 (keep `statement.json`, `request.pae`,
and the signed envelope private and local):

```js
import {
  bindEvidenceSigningPlan,
  bindSigningPlan,
  openReleasePublisher,
} from './publisher/release-entry.mjs'

const evidenceSigning = bindEvidenceSigningPlan(evidencePlanBytes, evidencePlanSha256)
let current = { ...pinnedArchiveSnapshot, evidenceSigning }
const entry = openReleasePublisher({ origin, snapshot: () => current })

// After the maintainer downloads and hands off the private evidence envelope,
// atomically replace evidenceSigning with the later release signing plan:
const signing = bindSigningPlan(releasePlanBytes, releasePlanSha256)
current = { ...pinnedArchiveSnapshot, signing }

// On cancellation/rollback: restore { ...pinnedArchiveSnapshot } (neither key).
// On cutover: switch policy.route.mode to 'reviewed' (neither key).
```

`openReleasePublisher` enforces strict mutual exclusion (`evidenceSigning`
and `signing` together return `503`), rejects forged/swapped bindings or
changed archive bytes (`503`), returns `503` if a snapshot transition
races an in-flight read, serves `/evidence-signing/*` only while
`evidenceSigning` is active on the pinned 1.51.0 archive (`404 no-store`
after replacement, cancellation, or cutover on both warm and cold
workers), and never serves `statement.json` or `request.pae`.
`tests/evidence-signing-entry.mjs` verifies the full lifecycle
(`archive` → `evidence` → replacement → `release` → cancel/rollback →
cutover) against disposable fixtures (including an optional Chromium
smoke check when `CHROMIUM` is set).

### Delivering the signing cards for the 1.52 consent build

The publisher operator controls the HTTPS binding for
`https://prism.uor.foundation`. The repository supplies a Node fetch handler.
The publisher must connect it to the existing origin with the trusted archive
snapshot, active directory and identity bindings. Use the integrated #34 and
#38 tree so that the post-cutover identity and GraphQL handlers are present.
Do not redirect the maintainer to another origin or use the ordinary Sign &
Deploy action for the detached groups.

For the measured `505676f6` → `06e32b28` pair, select one card at a time.
The operator imports the following in the existing publisher process.
`pinnedArchiveSnapshot` is the clean archive snapshot without either card.
Use the reviewed digest from the private handoff, independent of the served
page and the plan file. Keep the code that selects a card private.

```js
import { bindConsentPlan } from './publisher/consent-plan.mjs'
import { openReleasePublisher } from './publisher/release-entry.mjs'

let current = pinnedArchiveSnapshot
const publisher = openReleasePublisher({
  origin: 'https://prism.uor.foundation',
  snapshot: () => current
})
// The existing HTTPS handler delegates requests to publisher.fetch(request).
function selectCard(stage, publicPlanBytes, independentDigest) {
  const binding = bindConsentPlan(stage, publicPlanBytes, independentDigest)
  current = { ...pinnedArchiveSnapshot, ...binding }
}
```

1. For the independent review use `selectCard('evidence', evidencePlanBytes, evidencePlanSha256)`.
   Supply the public commitments from `evidenceSigningPlan` only. The maintainer
   selects the private statement and signing bytes locally. Keep the returned
   envelope private. Verify it through #34 before preparing the release plan.
2. After the separate queue review, use `selectCard('release', releasePlanBytes, signingPlanSha256)`
   with the exact output of the verified `stable-command.mjs signing-plan`
   command. This replaces the evidence card. The release plan must match the
   measured bundle, archived revision and four groups of 60, 60, 48 and 67
   unique records with the kernel head last.
3. On cancellation set `current = pinnedArchiveSnapshot`. On authorized cutover
   select the independent reviewed snapshot without either card. Follow the
   activation, cold readback and rollback checks above.

While each corresponding card is selected, run its read-only preflight
from the integrated dispatch-model directory before inviting the maintainer.

```sh
node tests/archive-preflight.mjs --live --consent-evidence "$EVIDENCE_PLAN_SHA256"
node tests/archive-preflight.mjs --live --consent-release "$SIGNING_PLAN_SHA256"
```

These commands compare the archived page including the script integrity tag,
manifest, anonymous MCP tools, action bytes, plan digest and release subject.
They send no account credentials or signing requests. A failed check leaves
the maintainer handoff pending. The checks cannot establish custody, approval
or activation. A different final distribution requires fresh review.

The following offline test generates a plan from disposable staged records,
checks the 235 records and confirms that the disposable parent revision
cannot be used for delivery. It stops before a proposal. Set `RELEASE` to
the #34 dispatch-model directory containing the reproduced pair.

```sh
node tests/archive-preflight.mjs
node --max-old-space-size=4100 tests/parent-receiver-control.mjs --measured-runtime --review --delegated --consent-delivery --pair \
  "$RELEASE/build/consent-inventory.json" "$RELEASE/../../docs/evidence/consent-inventory-measurement.json" \
  "$RELEASE/build/measured-consent-inventory.json" \
  505676f6b7196727afaf77a95b1e2d3049370a31a2ae2d62794dd8852603620e \
  06e32b28b66b4cfe79237ef1bcf6b486771159a2598db49d076a2bcca88ca7ac
```

## Bootstrap signing for the 1.52.0 files

The 1.51 Account page uses the selected entry in the Prism vault. Its Bootstrap
page reads the older single key slot and enables signing even when the key does
not appear in DNS. Rekor can accept those signatures while the resolver skips
the parts. Compare the trusted public key and exact payload on readback.

For the direct bootstrap of 06e32b28, build the temporary host from the pinned
1.51 translator under build/dispatch-model. The output path must be new.

```sh
node publisher/bootstrap-vault.mjs /tmp/prism-bootstrap-host.mjs
node tests/bootstrap-vault.mjs
```

Set CHROMIUM to a browser executable if Playwright does not have one. The
optional first argument to the test is the local handoff directory containing
01-Prism-1.52.0-files.json and verification/activation.request. Keep those
files outside the repository. The test uses temporary profiles, disposable
keys and a local ledger. It checks both files against the same SHA-256
commitments as the maintainer handoff. No real signing is performed.

This is an operator build for the HTTPS host. It leaves the archived
translator and 1.52 distribution untouched. The operator must first confirm
that the deployed host matches the pinned source and retain the old worker
for restoration. Install the temporary host only for the authorized
bootstrap window. Do not paste host code into a browser console. Its
Bootstrap page on prism.uor.foundation accepts only the two 1.52 files.
Restore the previous host after the window. Restoring the host does not
roll back an activated kernel.

Open Prism Account and select an existing enrolled device. A missing key
requires recovery through the publisher. The page never creates, copies,
imports or overwrites a device key. It checks the selected key against the
DNS list on load and click, verifies each signature before sending, and
keeps the original ledger protocol. The two files require separate clicks.
Check all 233 signed parts against the resolver's first six records per
tag and exact payloads before supplying the activating head. A successful
upload alone cannot prove activation. Validate the head, stable revision,
browser and MCP separately. Direct bootstrap supplies no SCM review,
approval or promotion record.
