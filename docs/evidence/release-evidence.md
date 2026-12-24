# Release evidence integration

The [measurement](release-evidence.json) covers the independently rebuilt 1.52.0 contributor child, with no publisher writes. The two pending JSON strings occupy 414 escaped bytes. Replacing just those strings allows 29,893 escaped bytes total at the 8,388,607 byte ceiling. No publisher signature is available.

From build/dispatch-model with locked dependencies, Playwright Chromium, the contributor build and Node 22.23.2, run

```sh
node tests/factor-probes.mjs --workspace build/handoff-files-seed.json build/handoff-files-child.json --edits models/witness-catalog-authority.json --edits models/handoff-release-files.json issuer navigation onboarding transactions factor-observe
node tests/capability-transcript-review.mjs
node tests/release-evidence.mjs
```

The independent standards run needs wasm-tools 1.258.0 with SHA-256 `ea93fb629a38fa65d7ee6e288dcdd550f6692c7ecfb5b245cce99e8942ebee02`. Both engines passed 36 profiles and 79 negative cases with no unverified profiles. The GraphQL submit check verified twelve signed telemetry refusals with zero fixture writes. Ten local DSSE checks exercise the review boundary with a disposable maintainer. Both local engines caught 52 planted defects. The original child still has pending documents and fails ranks 28, 30 and 32. Rank 27 passed.

## Reproducing the measurement

The full witness takes 27,819 escaped bytes. With the transcript it exceeds the budget by 6,518 bytes. Its compact projection takes 20,943 bytes, leaving **358 bytes** after the 8,592-byte transcript. These figures apply only to the measured child. Regenerate both reports and measure again for any new image.

The [recorded report](standards-report.json) fixes one observation for a byte-for-byte regression. The [earlier standards witness](../standards-witness-v1.md) came from another run. Disposable signatures and each SLSA invocation ID enter the records digest and therefore the full witness digest. The default test checks the current run against its own issuer, passkey, provenance and signed stage inputs, verifies both engine digests and requires the same dependency closure aggregate and byte-identical projection as the recorded run.

For a sizing replay, omit `factor-observe` from the first command and add `--recorded-standards` to the last. This checks the pinned report and witness digests while still requiring the local gates and capability run. Use `--diagnostic` to skip measurement entirely. No mode supplies a publisher signature or qualifies a release.

Use rebuildReviewSubject with independent parent and edits. Supply releaseBinding with the trusted publisher directory, maintainer identity, public key and independently replayed capabilityReport. Pass that binding to statementFor before requesting the reviewer signature. verifySubmission requires the same independent context, trust and exact files. It compares the full final serialization, checks both document references and reproduces the standards witness. The optional compact form retains every verification row and binds the recomputed dependency proof by digest. Neither projection has been admitted here. Check final admission and hosted receipts separately before proposing any release.

Replayed #33 against this exact child. The independently regenerated transcript matches the checked-in document and accounts for 8,592 escaped bytes. It leaves 21,301 for the standards witness. All 35 advertised capabilities were inventoried, 21 mutations rejected and 11 checks exercised on both engines. The transcript accurately reports runtime.accepted as false. A disposable signed review submission with that transcript failed despite success telemetry. The signature now covers the independent capability report digest as well.

## Two-document refusal

The recorded replay applied exactly the witness projection and the regenerated capability transcript in memory. A byte comparison against the original serialization allowed only these two JSON bodies. The resulting 8,388,249 bytes hash to SHA-256 038907048b0bc411482b0817c8ba749a97792b4ce9910f1f27b98c7a8b54a3a6. The report includes both body differences and the recomputed subject.

Both local engines re-evaluated the materialized distribution. Neither rank 25 finding recurred. Target rules 27 and 28 passed. Both engines still refused ranks 30 and 32 and reported zero admitted profiles. The separate independent standards checks passed all 36 profiles. A signed local review with the exact two documents and success telemetry failed on the negative runtime vector. No release, staging operation or publisher signature was issued.

## Binding independent journey results

The reviewer supplies the exact browser and machine summary buffers in `trust.journeyReports` after independent replay, plus the authenticated publisher ledger identifier in `trust.authenticatedLedger`. Never populate these from the submission. The DSSE predicate binds both SHA-256 digests in addition to the two inventory hashes. Diagnostic statements can record null. A release requires both reports, the same reviewed child, matching kernel and declared steps, two agreeing engine outcomes, complete browser postconditions, receipts and the same authenticated ledger. These checks cannot establish the provenance of the reviewer inputs on their own.

The [#27 run](https://github.com/afflom/prism-console/tree/205bee0ec29f5fe6c0509e6d991e9f71db6d18f3/docs/evidence) supplied browser digest `a56b93fdf154cd2833c1090b04270c41e4084a5931d60c678b63539f4cb7ad5b` and machine digest `56d5470694a46af29efdfc0aa6d8a6befa2d4bbe3a70d17874e52152abfa0ac9`. Its own 1497af91 image failed on J-24 with five incomplete rows. A trailing space invalidated the binding. An unsigned in-memory control exercised the remaining checks and rejected ten mutations. Separately, the disposable signer on 197b975a rejected report substitution. Neither run authorizes release.

With the #27 checkout at that commit in PR27 and its image rebuilt, run

```sh
node tests/release-journeys.mjs "$PR27/build/dispatch-model/build/combined-handoff.json" "$PR27/docs/evidence/browser-combined.json" "$PR27/docs/evidence/machine-combined.json"
node tests/release-evidence.mjs --recorded-standards
```

## Capability replay on migration builds

| Reviewed image | Both bodies, escaped bytes | Fresh transcript | Remaining for a witness |
| --- | ---: | ---: | ---: |
| [#27 combined SCM](combined-handoff-review.json) | 45,077 | 8,592 | 36,485 |
| [#35 running publisher](publisher-combined-view-review.json) | 38,433 | 8,592 | 29,841 |

Both local runs reassembled the outer component, checked the kernel digest and derived a separate subject. Each ran 11 checks on both engines, covered 35 advertised capabilities, rejected 21 mutations and caught 52 planted defects per engine. Rank 27 passed. The transcript still reports a failed runtime.accepted check. Ranks 28, 30 and 32 refused both pending distributions.

The remaining space is a ceiling. Neither run produced a fresh standards witness. The independent workspace assembler requires an authenticated base and ordered edits. The pinned bootstrap generations tested here do not establish that provenance. Both runs refused the contributor child's standards and capability reports. The original child still accepts its own observations for projection and rejects a substituted portable engine digest. No release artifacts were signed or submitted.

Rebuild the [two pinned inputs](https://github.com/afflom/prism-console/blob/b5efc8c/docs/evidence/publisher-bridge.md#running-publisher-and-cold-recovery) and place them under build/dispatch-model/build using the names below. From build/dispatch-model after the contributor build run

```sh
node tests/capability-transcript-review.mjs
for image in combined-handoff publisher-combined-view
do
  node tests/capability-transcript-review.mjs "$image" || exit 1
  node tests/release-image-review.mjs "$image" || exit 1
done
```

## Same installation for both journey reports

The release check now requires the full redacted ledger identity in both `environment.ledger` fields and from the independent reviewer in `trust.authenticatedLedger`. The machine scope must also be `publisher-testnet`. The identity has exactly four fields. The kind is `publisher-testnet`, the publisher is `uor://uor.foundation`, installationSha256 identifies the verified installation receipt and ledgerSha256 identifies its ledger. Both digests use lowercase SHA-256 hex. The service binding's observed x-prism-ledger header must agree with the verified installation. Headers cannot establish publisher trust by themselves.

The existing fixture reports remain diagnostic inputs. The release test refuses the original machine report even after a browser-only change and also when a fixture scope carries publisher-shaped metadata. Nineteen mutated pairs fail the synthetic control, including missing machine identity, substituted installation, mismatched ledger and two matching reports for the wrong ledger. No hosted reports have been supplied.

## Independent fresh replay of the contributor child

The review coordinator ran [#31's fresh observations](https://github.com/afflom/prism-console/pull/31#issuecomment-7968251437) and [#34's attachment checks](https://github.com/afflom/prism-console/pull/34#issuecomment-7968392716) on the same pinned Linux host, at 092eae58 and d61cbb7d respectively. The operator kept the raw observation files private. The published [measurement](release-evidence.json) remains the recorded run.

The fresh standards report had SHA-256 `18dc0f69357aecc880e3b8b4e271121eccf7782b68396c33e12da02e515306a1`. Both engines passed all 36 profiles and 79 negative cases each. The staging envelope matched that session's in-toto observation. The full witness digest differed as expected for a new session. The projected witness and two-document distribution matched the recorded digests exactly.

| Subject on 197b975a | Fresh SHA-256 |
| --- | --- |
| Full witness | `a2906768931ec4046d4ff7747cb8f12063fe758d1b16a57e1f2b8936effbd9e5` |
| Projected witness | `edd7069053553fe0cee8ee99c8a9378fd11a1cdc222736c20ea456926c6447fb` |
| Distribution | `038907048b0bc411482b0817c8ba749a97792b4ce9910f1f27b98c7a8b54a3a6` |

The distribution occupied 8,388,249 bytes with 358 spare. Rank 28 cleared. Ranks 30 and 32 still refused the declaration. This local replay provides no publisher signature or hosted installation evidence and cannot be transferred to another image.

## Archived staging of the measured distribution

The [archived 1.51.0 receiver](https://github.com/afflom/prism-console/blob/0b9c314/build/dispatch-model/tests/parent-staging.mjs) processed 03890704 in memory with a disposable account, its own 7.8.0 seals and an isolated fixture ledger. The [result](parent-staging-03890704.json) includes 397 verified writes out of 398 attempts. Both attached documents, the head and all 221 ordered bundle parts were accepted for storage. The receiver refused runtime-capabilities.json with HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN. No proposal was submitted and the queue stayed empty.

The archived storage check accepts the capability transcript even though allChecksPassed is false. The independent submission check still rejected that exact distribution and both local engines refused ranks 30 and 32. The distribution is retained only in memory. No publisher authority or approval is inferred from the storage results.

Use the recorded standards run and the same prerequisites as above. Set BRIDGE and RELEASE to the absolute build/dispatch-model directories from #35 at 0b9c314 and #38 at c63aaef.

```sh
node --max-old-space-size=3000 tests/release-evidence.mjs --recorded-standards --parent-evidence "$BRIDGE/tests/parent-staging.mjs" "$RELEASE/verifier/stable-release.mjs"
```

### Compacted account observation subject

Reproduce #8 at 2152212440262e16ae49280457557f35eae68a12 using its
runtime-admission.md and copy build/compact-browser.json into this
checkout's build/dispatch-model/build directory. From build/dispatch-model run

```sh
node --max-old-space-size=2400 tests/capability-transcript-review.mjs compact-browser
node --max-old-space-size=2400 tests/release-image-review.mjs compact-browser
```

See [the subject review](compact-browser-review.json). Both engines evaluated
11 checks covering 35 advertised capabilities. The review refused 21 mutations
and rejected the two older reports. Only runtime.accepted fails. The fresh
8,592-byte escaped transcript leaves 26,607 bytes for the standards witness
on this subject. The witness is missing, ranks 30 and 32 fail, and the
image remains ineligible for release. Recompute both documents after any
further change to the subject.

### Compact inventory service with bounded head reads

Use #8 at 62d47ff and #48 at 4e84543 to reproduce short-scopes.json
as described in runtime-admission.md. Copy it to this checkout's
build/dispatch-model/build and run from build/dispatch-model.

```sh
node --max-old-space-size=2400 tests/capability-transcript-review.mjs short-scopes
node --max-old-space-size=2400 tests/release-image-review.mjs short-scopes
```

The [317617da review](short-scopes-review.json) evaluated all 11 capability
checks and refused 21 mutations. The 8,592-byte escaped transcript leaves
24,328 bytes for the standards witness on this subject. Both earlier reports
were rejected. The check runtime.accepted still fails. This rehearsal does
not provide a publisher witness, runtime approval or release authorization.

### Integrated handoff, ownership and queue editor

Build [4931d293 on #8](https://github.com/afflom/prism-console/blob/00b672d/docs/evidence/runtime-admission.md#handoff-review-with-the-compact-queue-ownership-and-studio)
and copy build/lexical.json to build/dispatch-model/build here. Keep the
earlier short-scopes.json for the binding regression. From build/dispatch-model
with the original capability report in build/, run

```sh
node tests/replay-bindings.mjs
node --max-old-space-size=2400 tests/capability-transcript-review.mjs lexical
node --max-old-space-size=2400 tests/release-image-review.mjs lexical
```

The replay service exports checks through a local named d on this build.
The verifier follows that reference and requires the count and allPassed
to read the same unique definition. On both the old and new image, a
consistent rename preserved all 11 rules and changed the service digest.
Eight malformed bindings or lists failed per image.

[Measured subject and admission](lexical-release-review.json) cover the 8,353,955-byte
editor. Both engines evaluated 11 checks for 35 advertised capabilities.
The suite refused 21 mutations and the subject check rejected both previous
reports. Only runtime.accepted failed in the capability transcript. The
pre-attachment admission run refused ranks 28, 30 and 32.

The fresh transcript uses 8,592 escaped bytes, leaving 26,474 of 35,066 for
the standards witness. The earlier 20,943-byte witness estimate would
leave 5,531 bytes. A new independent witness and final attachment checks
are still required. This local measurement does not authorize release.

### Installation and independent successor on J-29

Use absolute build/dispatch-model directories for BROWSER (#27 f9600dd),
BRIDGE (#35 f1661ad), STABLE (#38 5b14c33) and INDEPENDENT (#31 e5cbde45).
Start here with the original f200541f installation image in BRIDGE.

```sh
export RELEASE="$PWD"
(cd "$BROWSER" && node --max-old-space-size=2900 tests/browser-hosted-review.mjs "$BRIDGE" "$STABLE" --release-pair "$RELEASE" "$INDEPENDENT")
node tests/installation-attachment.mjs "$BRIDGE/build/publisher-testnet.json"
```

The four edits from #30 aba40809 produced
3179d9e5e9357e319f7c51b53fd92595f802a92bcc425a1ec23fc733a2b21a15.
The independent replay matched 830 functions and 42 assets. The old head
control reused the installed kernel metadata and yielded only 36 of 37
browser controls. Preparing the head against the rebuilt kernel gave all
37 with the complete 397-record inventory. The original CSS-only control
and its 73 refusals still passed.

The browser report keeps f200541f as the installation. The machine side
uses 49 in-memory synthetic rows derived from the installed contracts.
The release check accepted this pair and refused eight controls including
the original browser report under the new report digest, a substituted
installation on either side, missing receipt and mixed successor inputs.
The independent attachment comparison accepted two fixture bodies marked
allPassed false and refused three byte changes. These are shape checks
only. No positive reports were saved, no real machine run was inferred,
and neither fixture qualifies for release.

### Combined Studio and browser measurement image

Copy build/measurement-combined.json from #8 (b0e2a65d), retaining the
short-scopes, lexical, factor seed and original transcript fixtures.
From build/dispatch-model run

```sh
node tests/replay-bindings.mjs
node --max-old-space-size=2400 tests/capability-transcript-review.mjs measurement-combined
node --max-old-space-size=2400 tests/release-image-review.mjs measurement-combined
node tests/factor-probes.mjs --measurement issuer navigation onboarding transactions
node tests/factor-probes.mjs --measurement factor-observe
```

[Combined local review](combined-release-review.json) measures 30,028
escaped bytes for both bodies. The fresh 8,592-byte transcript leaves
21,436 for the standards witness. Its runtime.accepted check failed.
The two engines covered 11 checks, 35 capabilities and 21 mutations.
Ranks 28, 30 and 32 still refused the pre-attachment subject.

The transaction probe now signs the complete prepared statement shape,
recomputing the candidate revision and release digest after changing an
operation. This reaches the admission rule on the new release path.
The old contributor and combined runs rejected all twelve altered
telemetry submissions without writes and accepted a valid local submission.
The combined staging run refused runtime-capabilities.json.

Measurement mode pins a local cold rebuild separately from the independent
workspace assembler. It creates no verification archive or publisher
attestation. The final standards command requires the exact Node and
wasm-tools binaries above. The available x86-64 Linux release of
wasm-tools 1.258.0 hashes to 282e0014d38daf233cb10fb92815813b339e2b7f8b4734f6698f0176c7d99424.
It cannot establish the reviewed validator identity. No fresh witness
or final fit is claimed.

### Machine replay on a reviewed publisher installation

Use BRIDGE for #35 at 07b92d9 with the review-v2 isolated package.
MACHINE_BUILD is the directory with #28's historical runtime-integration.json
and machine-journeys-report.json. From build/dispatch-model run

```sh
node tests/publisher-machine.mjs "$BRIDGE/build/review-slot.json" "$MACHINE_BUILD"
node tests/machine-slot.mjs "$BRIDGE"
```

The original fixture still replays 49 journeys on both engines. The
isolated control tests the three full discovery documents on both
interfaces, JWKS against the independent key-set digest and missing,
foreign or stale responses. MJ-48 compares the ordered contradiction
codes and verdict to a new two-engine admission run on the exact image.
Four refusals were observed. Two pending documents and all passed are
separate counterexamples. Changing scope and ledger labels cannot
upgrade the old report.

For a publisher review call reviewPublisherMachine in
verifier/publisher-machine.mjs with the bundle Buffer, original raw
capture Buffer and an independently authenticated object containing
installation (the #35 verifyModeledInstallation result), captureSha256
and jwksSha256 (SHA-256 of canonical JSON). The report must record the
verified origin and ledger in environment and the response origin and
ledgerSha256 header on every call. MJ-19 records the complete server,
OpenID and resource documents in order on both interfaces. Each fetched
document must have HTTP 200. Historical browser differences cannot
authorize publisher discrepancies. Use the result Buffer as the machine
journey report and pass proof as trust.machineProof in the same reviewer
process. Recompute by replay after restart. The J-29 control now tests
the shape separately and checks that release refuses its synthetic pair.

Two disconnected opens of the actual alternate slot matched the OAuth
server and resource projections with the returned documents. The OpenID
endpoint returned 503 and the supplied JWKS differed from the projected
set. Both block full machine replay on this diagnostic package. No writes
or publisher claims were made.

### Capture on a modeled issuer

The two historical fixture runners share discoveryStep and retain the
three-string comparison. The publisher adapter in tests/publisher-capture.mjs
calls the same reader with full documents. Supply the verified #35
installation, a request transport and a monotonically increasing sequence
allocator to capturePublisherSteps. It observes MJ-19, MJ-20 and MJ-48.
Each call records actual response ledger, origin, method, HTTP status
and RPC echo where applicable. Redirects, a foreign ledger or an absent
header stop capture. The publisher reader requires the key-set digest
bound to the verified installation.

Run from the #35 model directory with RELEASE set to this absolute
build/dispatch-model directory.

```sh
CHROMIUM=/usr/bin/chromium node tests/issuer-slot.mjs "$RELEASE"
```

In the disconnected issuer exercise, two cold opens each supplied eight
calls and rejected both header faults. Each full OpenID document matched
the isolated issuer policy. The two public signing keys matched the
compiled projection. The observed four refusal codes agreed with
independent admission on both engines. These are three isolated journeys
only. They do not satisfy the full 49-journey publisher gate.

For the historical regression run tests/machine-journeys.mjs with
`--bundle build/runtime-integration.json --only MJ-19,MJ-20,MJ-48 --part legacy-issuer --mcp-only`.
The original native and portable outcome digests matched pairwise.

### Integrated selection and modeled edge calls

Repeat the local capability and release checks above for the two images
from #8 edde8b9. Copy their build outputs under the same filenames.

```sh
node tests/replay-bindings.mjs
for image in selection-measurement-combined-short edge-calls
do
  node --max-old-space-size=2400 tests/capability-transcript-review.mjs "$image"
  node --max-old-space-size=2400 tests/release-image-review.mjs "$image"
  cmp "build/$image-review.json" "../../docs/evidence/$image-review.json"
done
```

| Local subject | Escaped transcript bytes | Bytes left for the witness |
|---|---:|---:|
| [fe8d04ec](selection-measurement-combined-short-review.json) | 8,592 | 54,705 |
| [378ec355](edge-calls-review.json) | 8,592 | 53,619 |

Both engines ran 11 checks covering 35 capabilities. The 21 mutation
controls passed on each image. The transcripts differ and both reject
prior reports. Neither image passes runtime.accepted. The room measured
here does not establish that a complete fresh witness will fit or pass.

### One installation for browser and machine replay

A ledger and installation request can be shared by different serving
packages. For a packaged run, use #35's bindSlotPackage result as the
verified installation on both sides. Include requestSha256,
packageManifestSha256 and slotSha256 alongside origin and ledger in the
machine capture environment. The reviewer compares all three digests
with its independently supplied installation, carries them into the
machine summary and requires the same values in #27's browser report.
A packaged report cannot be paired with a historical report that lacks
the package identity. The signed report hashes and raw machine replay
are still required.

From build/dispatch-model run `node tests/journey-installation.mjs` to
exercise the identity checks with disposable values. A separate combined
rehearsal used #35's corrected Studio manager 0305ecf7, --model-ownership
with temporary issuer keys, and --model-shell. Two opens each matched
five shell paths and eight calls for MJ-19, MJ-20 and MJ-48. Chromium
completed both consent flows. These checks cover three machine cases
and package compatibility only. They supply no publisher receipt.

### Replaying the separate OpenID and namespace endpoints

Use the #35 model directory at 5d4da40e with the Studio manager
`build/publisher-studio-ownership.json` (0305ecf7) built as described in
`docs/evidence/ownership-installation.md`. Set RELEASE and JOURNEYS to
absolute paths to the respective #34 and #27 (666f6ff1) build/dispatch-model
directories. Set CHROMIUM to the browser executable for the second run.

```sh
node "$RELEASE/tests/issuer-machine.mjs" "$JOURNEYS"
node tests/issuer-slot.mjs "$RELEASE" --ownership-shell
```

For MJ-19, MJ-20 and MJ-48, each of two opens recorded nine calls on
image 9657c765. The namespace keys matched the image and the OpenID
keys matched the installation. A different valid issuer for the same
image failed review. The checks also rejected missing and reordered
calls, incorrect status, origin or ledger, and changed key documents.
The single endpoint run recorded eight calls per open and both browser
consent flows passed. These isolated runs use temporary keys and a
disposable installation. Full hosted replay remains outstanding.

### Checking a bound issuer against fallback OAuth metadata

Use the #35 model directory at 0f4e58c and #27 at e257ef6. Keep the same
ownership ledger and paths as in the preceding section.

```sh
node "$RELEASE/tests/issuer-machine.mjs" "$JOURNEYS" --bound-issuer
```

On 2b032237 the compiler projects the fallback OAuth document. The worker
serves a different discovery document when the issuer is bound. The
reviewer selects it from the independently verified installation using
the digest of runtime issuer discovery. The captured responses cannot
choose their own expected issuer.

Two cold opens each recorded nine calls across MJ-19, MJ-20 and MJ-48.
Replacing either discovery result with the other or reversing them failed.
A changed discovery digest, a missing digest with the bound keys and a
second issuer on identical image bytes failed. With the namespace key
digest alone the same image retained fallback metadata. The single-route
control recorded eight calls per open and both consent flows passed.
These checks used isolated storage and disposable identities.

### Measuring the Studio build with private storage

Use #35 at 0f4e58c2 and follow its docs/evidence/ownership-installation.md
to produce the Studio manager. Set BRIDGE to that checkout's absolute
build/dispatch-model path. From this branch's build/dispatch-model,
start with the contributor child produced by first-build.mjs and the
installed test dependencies. The first review generates the earlier
report used to check that evidence from a different image fails.

```sh
node tests/capability-transcript-review.mjs
cp "$BRIDGE/build/publisher-studio-ownership.json" build/
node tests/capability-transcript-review.mjs publisher-studio-ownership "$BRIDGE"
node tests/release-image-review.mjs publisher-studio-ownership
```

For 0305ecf7 the two engines used separate temporary SQLite databases.
The runner checked the ledger identity on each request and reply. It
covered 11 checks and 35 advertised capabilities and rejected 21 altered
reports. The candidate failed `runtime.accepted`. Ranks 28, 30 and 32
refused the image before evidence attachment.

The bundle used 8,361,811 bytes. Replacing both pending bodies gives
27,210 bytes for escaped JSON. The measured transcript used 8,592,
leaving 18,618 for the standards witness. This isolated measurement
cannot attest to a hosted run or authorize a release.

### Integrated runtime sizing

Use the corrected #8 measured-owner.json from da85bb1d with the factor
seed and earlier capability report available. Set RUNTIME to its absolute
build/dispatch-model directory. Use the native wasm-tools 1.258.0 matching
the catalog before starting the standards probes.

```sh
cp "$RUNTIME/build/measured-owner.json" build/owner-fixed.json
export PRISM_MEASURE_IMAGE=owner-fixed
node tests/capability-transcript-review.mjs owner-fixed
node tests/release-image-review.mjs owner-fixed
node tests/factor-probes.mjs --measurement
node tests/measurement-witness.mjs
```

The measured transcript takes 8,592 escaped bytes on 1b420669, leaving
21,258 for the witness. Admission refused ranks 28, 30 and 32. The last
command checks the freshly projected witness and independently rechecked
transcript on a copy in memory. It does not save a distribution or issue
an approval. The transcript still reports runtime.accepted as failed.

## Prepare and verify a selected generation

From build/dispatch-model select the generation by a separately reviewed
digest. Inspection needs no private inputs. The final argument can be
followed by a fresh standards-report.json for this exact subject.

```sh
pin=1b420669d0d602fe533d1515da5f2928326242d7d111b4acdd91254b98e9f7ef
node verifier/release-evidence-handoff.mjs inspect "$pin" build/owner-fixed.json build/owner-fixed-capability-transcript-report.json
node tests/release-evidence-handoff.mjs
```

[This inspection](owner-handoff-inspection.json) found runtime.accepted
false and ranks 28, 30 and 32 refused. It has no local witness because
the installed validator differs from the catalog. Use Node 22.23.2 and
the matching native wasm-tools for factor-observe. The
[independent workstation run](https://github.com/afflom/prism-console/pull/8#issuecomment-7982379355)
verified all 36 profiles. The escaped projection was 20,943 bytes and the
transcript 8,592. The total would be 8,388,292 bytes, leaving 315.
Neither run produced a reviewer request or a candidate.

The following commands take a trusted local operator module, never code
from a submission. Its default export supplies the inputs below. Paths
to other branches refer to trusted build/dispatch-model directories.

| Property | Input |
| --- | --- |
| workspace | #31 root, assemblerReference for the immutable private wasm-tools index, authenticated draft and compile functions, trustedRoot, reference, selection, lineageReference and policy for reviewWorkspaceRevision |
| bridge, journeys, stable | #35, #27 and #38 trusted code roots |
| installation | #35 config with packageDirectory, modelBytes and trusted authorizationKey, active pins, and handoff with canonical receipt and recovery Buffers and detached signature |
| browser | #27 indexBytes, independently pinned reviewPin, private load function and any successorBytes |
| machine | Private operator workspace path in `workspace` or raw capture in `bytes`, plus independent `captureSha256` |
| observations | Private directory with the five observationFiles defined in evidence-review.mjs |
| capabilityReport | The independently regenerated transcript report's report field |
| directory, reviewer, publicKey | Trusted publisher directory, maintainer URI and Ed25519 public KeyObject |

Keep the two capability inputs distinct. The private observations directory
needs `capability-report.json` from the independent MCP and GraphQL vector
replay. The operator's `capabilityReport` is the transcript report's
`report` field. For a local check of the former run
`PRISM_MEASURE_IMAGE=consent-inventory node tests/factor-probes.mjs --measurement capability-replay`
and inspect `build/consent-inventory-probes/capability-report.json`. Repeat
with `consent-successor` for the four-edit build. Both pinned distributions
require all 11 checks and the four negative cases on both engines. These
isolated observations do not supply a publisher receipt.

For captures from separate holders on the same installation, pass
`browser: {parts, reviewPin, successorBytes}`. Each part supplies its own
`{indexBytes, reviewPin, load}` as above. Use the independently reviewed
combined digest from #27's `PRISM_BROWSER_REVIEW_PARTS` replay as the outer
`reviewPin`. Keep every loader scoped to its private capture directory and
keep trusted pins, issuer keys and successor bytes outside those directories.
The handoff replays each part and the canonical union against the same
verified installation. Overlapping journeys, mismatched pins and mixed
single-index and multipart inputs fail. The union still needs all 37 journeys.

For the retained operator path, call
`runOperatorMachine({workspace,config,running,signer})` from
`publisher/operator-machine.mjs` while the isolated workspace is active.
Use the local workspace directory, materialized operator configuration
and result of `startWorkspace`. Reserve this process for the capture
during cold restarts, since the portable runner temporarily disables
WebAssembly compilation and the session blocks external fetch.
The synchronous `signer(subject,message)` returns an Ed25519 signature
Buffer for the approved test identity using its existing key. It receives
an audience-bound Testnet authentication message. Use only the enrolled
operator, owner and foreign test subjects on that isolated installation.
The capture runner does not issue certificates or change the directory.

The callback checks the full two-engine replay, active selection and
directory sequence before saving the private trace with mode 0600.
Keep the workspace private (0700) and retain it through both commands.
Return only `captureSha256` and `reviewSha256` to the reviewer. Independently
confirm the capture digest through the operator channel, then supply
`machine: {workspace, captureSha256}` in the private handoff module.
Both invocations reopen and hash the capture, verify the installation
signature and replay against the browser installation. The machine
summary cannot substitute for the capture. The disposable common-package
test does not retain a capture for this workflow.

```sh
node verifier/release-evidence-handoff.mjs request "$pin" "$OPERATOR" "$NEW_DIR"
node verifier/release-evidence-handoff.mjs verify "$pin" "$OPERATOR" "$NEW_DIR" "$DETACHED_ENVELOPE"
```

Request reproduces the workspace and reviews both journey inventories
and final admission before writing anything. It saves the two attached
bodies, final.json, the canonical statement.json and the corresponding
DSSE request.pae. Keep the directory private. The independent reviewer
independently reproduces the request and compares the exact bytes before
signing `request.pae` with the active maintainer Ed25519 key in their custody.
Return the following JSON privately to the operator.

| Field | Value |
| --- | --- |
| payloadType | `application/vnd.in-toto+json` |
| publicKeyRaw | The trusted public JWK x in base64url |
| payloadBase64 | Standard padded base64 of the exact canonical statement.json bytes |
| signatureBase64 | Standard padded base64 of the 64-byte signature over request.pae |

This signature covers the evidence review. The separate SCM approval still
requires the maintainer. Verification checks the DSSE framing, reruns the inputs, compares
the regenerated sealed bytes and statement, and calls verifySubmission.
The #38 command calls verifiedRelease in process to consume exactly those
bytes and review. No command submits a release.

For a modeled workspace supply `workspace.origin` with the #31 files
(base, model, request and receipt Buffers) and pins (modelSha256,
imageSha256, requestSha256 and receiptSha256). Its image must match
trustedRoot. For the newer packages, also set `workspace.origin.pins.changes`
from the [independently reviewed layout](https://github.com/afflom/prism-console/blob/9c2e05b3/docs/evidence/independent-review.md#later-builds).
Use `["kept-audience","modeled-replay"]` for `a33a0f8c`. For `dd10b701`
append `"separate-issuer"`. Omitting this list selects the original layout.
The signed #35 installation for
journey replay must match the rebuilt candidate. The J-29 verifier uses
the trusted directory and #38 inventory over successorBytes when present,
otherwise the reproduced candidate.

```sh
node --max-old-space-size=4000 tests/handoff-inputs.mjs "$REVIEW_ROOT" "$STABLE" "$BRIDGE"
node tests/release-evidence-handoff.mjs
```

The first check loads the actual frozen assembler through fixture private
part reads, rejects missing and substituted references and confirms its
reference in the final independent review of 821b46ac from dd10b701.
It also verifies 397 signed rehearsal records with a worker-produced
kernel head on both J-29 paths and rejects changed bytes. These disposable
inputs establish neither operator approval nor release readiness.

## Release trust and authority settings

Rebuild the [two combined images at 943fab5](https://github.com/afflom/prism-console/blob/943fab5/docs/evidence/authority-sites.md#composition-with-the-release-trust-rules)
and put them in build/dispatch-model/build. Repeat the capability replay
above with `authority-trust` and `authority-trust-edited` as the two image
names. Both checks require the contributor transcript as a negative control.

| Image | Available for both bodies | Transcript | Left for standards |
| --- | ---: | ---: | ---: |
| [Authority controls](authority-trust-review.json) | 33,548 | 8,592 | 24,956 |
| [Four edits](authority-trust-edited-review.json) | 33,544 | 8,592 | 24,952 |

All sizes are escaped bytes after replacing 414 bytes of pending documents.
Each replay checked 11 capabilities on both engines, refused 21 mutations
and rejected the earlier standards and capability reports. Both local
images failed runtime.accepted. Ranks 28, 30 and 32 still refused them.
These figures measure capacity only. No attached witness, signed
submission or stable deployment was produced by this check.

### Served J-29 handoff on an isolated installation

Use a **separately reviewed successor**. The application being observed
cannot satisfy its own browser requirement by supplying an assertion of
success. A rebuild receipt remains pending. The original graph, checkpoint,
Testnet response, catalog and replay links are checked before the browser
requests an attachment. Its initial assembly readback stays blocked if this
request or any later comparison fails.

The gateway accepts an optional `operator.successor` on startWorkspace
(or `successor` on mountTestnet). Supply `{config,pin,sealed,envelope}`
from the independent verification command above. All four are private
operator inputs. The gateway reruns verifiedRelease before serving evidence
and compares the reviewer directory with the active directory. This runs
the same issuer, signature, observation, journey, two-body comparison and
final admission checks as release preparation. Do not point the review
back at the installation being mounted. A directory reopen drops the
attachment. Reverify with the current directory on the next mount.

A same-origin authenticated maintainer can POST the exact parent, original
review subject digest and rebuilt bundle SHA-256 to `/reviewed-successor`.
The handler checks GraphQL whoAmI against the active ledger. It returns only the
two body texts, their original and final bindings and the independently
reviewed standards results. Missing approval returns 404. Private references,
signatures and directory contents are never served by this route.

The controller transform in bootstrap/reviewed-successor.mjs is applied
after the modeled handoff review. It keeps the original Testnet replay,
replaces the two pending texts in a copy, checks the bundle and review
subject digests and rechecks the standards rows before switching the
staging input and assembly readback together. No releaseReady flag is
turned on. The staging code consumes the new per-asset digests and bundle
identity. The graph signal and queue readback use that same identity.

#### Reproduce the isolated controls

Use absolute dispatch-model directories for STABLE (#38 feec77b) and
BRIDGE (the #35 build with issuedCertificates support in the disposable
workspace helper, including build/replay-bound/visible.json and
build/publisher-studio-ownership.json). Set CHILD to the private rebuilt
821b46ac distribution and SERVED to a new private output path. Use the
197b975a handoff files and #33 report from the evidence checks above.
Set CHROMIUM to the local executable.

```sh
node tests/handoff-inputs.mjs "$PWD" "$STABLE" "$BRIDGE"
node tests/publisher-gateway.mjs "$BRIDGE/build/replay-bound/visible.json"
node tests/successor-access.mjs "$BRIDGE"
node tests/build-reviewed-successor.mjs "$BRIDGE/build/replay-bound/visible.json" "$SERVED"
node tests/served-successor.mjs "$SERVED" "$CHILD" "$STABLE"
```

The browser rehearsal extracts the emitted attachment, standards and
readback code. Its isolated response uses the recorded witness and #33's
in-memory completed-runtime control, checked against the independent
190b3614 transcript digest. The actual report fails runtime.accepted.
The test exercises a synthetic signed queue separately with disposable
keys and the #38 inventory verifier. It does not call the live submit
action or supply a hosted browser observation, approval or release.

Both engines emitted the same 8,371,098-byte serving image
013f8b9e2f6d052a433a89c869a8c0da4995cde0634eea1e462f468169417bb9.
The real slot admitted the disposable maintainer for the access check.
Anonymous, contributor, revoked, wrong-origin and wrong-ledger attempts
failed, and an unconfigured slot returned no evidence. In Chromium the
23 attachment requests included 21 refusals (pending 821b46ac, five binding changes,
two altered documents, the actual failed transcript even with both hashes
recomputed, three malformed bodies, a changed response ledger, two replay
ledger failures, an omitted verification and five altered standards fields).
The emitted mcpCall read the ledger header from nine intercepted MCP
responses. A missing or mismatched header kept assembly blocked. These
responses contained no Testnet verdict. The rehearsal copy had SHA-256
b0681dce1ee6387bfd8ac7d70d923debcaa300301cf232f4f6786a33a876ba87.
The standards check, assembly readback, telemetry and 398 signed inventory
records matched. Using the pending bundle digest or dropping the head
failed queue review. The isolated receiver still needs a separately
admitted successor for the complete hosted J-29 submission.

The authorization regression uses the emitted proposalReview().authorize
with this image's 1.52.0 base, a 1.53.0 rehearsal successor and a disposable
nonextractable signing key. Only the original receipt reached the callback.
The page verified its signature locally. Copies, pending and self-asserted
receipts, a replacement during the head check and changes before or during
that check made zero signing calls. The WeakMap binds identity and canonical
contents, while the deep snapshot still protects the remaining proposal.
The stable target remains 1.52.0.

GraphQL whoAmI omits isDelegatedAgent for a directly certified identity in
this installation. That shape requires a unique matching subject and key,
current issuer, active maintainer certificate and non-agent URI. An explicit
delegation flag must be false. The request body is compared against the
expected lookup as it streams in. The page compares the ledger with the
Testnet reply and the standards fields with the exact projected witness,
including the per-row execution mode.

For the #8 composition at 4fed64f, pass its build/served-directory.json
as the first argument to tests/served-successor.mjs and append
`--directory-policy` after the stable directory. This switches only the
controller pin to dc66c912. The child and queue fixtures stay the same.
Both pinned controllers passed the signing and transport rehearsal.

Two more #8 images use the same three arguments followed by exactly one
selector. For build/factored-directory.json use `--factored` (d49cef41).
For build/issuer-controls.json use `--issuer-controls` (d2d1f9b2).
The runner rejects unknown selectors and any mismatch between selector
and image. Both passed the ledger, attachment, disposable signature and
synthetic queue tests. This checks the emitted browser code on a common
child fixture. It does not establish a positive publisher verdict for
either served kernel.

The same rehearsal passed with build/identity-browser.json selected by
`--identity-browser` (398d347a) and build/handle-browser.json selected by
`--handle-browser` (fcbc6985). Each served controller reached one disposable
signer, refused six receipt substitutions and rejected 21 of 23 attachment
requests. Both checked the 398 signed records and synthetic queue and
rejected a changed pending digest and a missing queue head. These results
cover the common 821b46ac fixture only. Runtime admission remains open.

### Staging and capacity on the corrected peer consumer

Use [the #8 build at bb6d58b](https://github.com/afflom/prism-console/blob/bb6d58b/docs/evidence/authority-sites.md#peer-address-admission-correction).
Copy build/peer-address.json into this branch's build/dispatch-model/build.
Use the [catalog-pinned binaries](independent-review.md#build-the-pinned-tools)
on PATH. The upstream prebuilt wasm-tools 1.258.0 binary has a different
digest from the one in this catalog. Run in build/dispatch-model with
Playwright Chromium installed and the contributor transcript available.

```sh
export PRISM_MEASURE_IMAGE=peer-address
node tests/capability-transcript-review.mjs peer-address
node tests/release-image-review.mjs peer-address
node tests/factor-probes.mjs --measurement transactions issuer navigation onboarding factor-observe
node tests/staging-integrity.mjs --measurement
node tests/measurement-witness.mjs
```

For another local measurement, add one reviewed bundle SHA-256 and source
BLAKE3 pair to the [measurement inputs](../../build/dispatch-model/tests/measurement-images.mjs).
Use the same image name for both review commands and `PRISM_MEASURE_IMAGE`.
The capability and admission checks read the bundle digest from that row.
The standards replay also checks the source digest and rebuilds the bundle.
New rows run the signed refusal checks by default. Only the historical
`owner-fixed` and `measurement-combined` runs omit them. A measurement
cannot authorize a release.

The earlier 79e31cf6 controller failed JS admission at part index 4 of
nine. A partial replay then reconstructed the wrong signed part count.
The probe now reports the original refusal immediately if it would stop
before the end of an asset. Independent staging review rejects incomplete
assets before checking the signatures against the recorded part count.

The [corrected image](peer-address-review.json) produced 173 signed
chunks over 40 non-evidence assets in the disposable transaction fixture.
The ledger recorded 172 writes. Rank 30 refused only runtime-capabilities.json.
The independent verifier rejected a truncated asset and 16 other mutations.
The 11 capability checks ran on both engines and rejected 21 mutations.
Only runtime.accepted failed. With pending evidence, ranks 28, 30 and 32
refused the image. No publisher attestation or approval was issued.

For the separate served-successor rehearsal, pass build/peer-address.json
as the controller and append `--peer-address` after the stable directory.
Using the 821b46ac child, the browser reached one disposable signer and
refused six receipt substitutions and 21 of 23 attachment requests. The
rehearsal verified 398 signed records and the synthetic queue.

The [two-document measurement](peer-address-measurement.json) binds
the two body digests to the original subject and records the new subject.
The native and portable observations agreed on 36 passing profiles and
79 negative cases each. The unprojected witness took 27,819 escaped bytes.
The verified projection used 20,943 and the capability transcript used
8,592. Replacing 414 bytes of pending content in 8,358,531 bytes produced
8,387,652 bytes in memory, with 955 left under the limit.

The verifier checked that only the two document bodies changed before
replaying both engines. Both rank 25 findings cleared and ranks 27 and
28 passed. Rank 30 still refused a host toolchain dependency and rank 32
still refused non-graphical authoring. Consequently prism_verify_standards
returned allPassed false and verifiedCount zero out of 36, despite the
independent profile results. The measurement does not issue a reviewer
request, save a distribution or change the release gate.

### Shared response headers on the peer-address image

For the [optional guest header change](https://github.com/afflom/prism-console/blob/0f1f59c8/docs/evidence/authority-sites.md#optional-json-response-header-factoring),
repeat the measurement commands above with `json-headers` in place
of `peer-address` in the image filename, environment and both CLI
arguments. This run covers the header change alone. It does not include
the later effect routing or text service changes.

The [pending review](json-headers-review.json) refused ranks 28, 30 and
32. Only runtime.accepted failed the 11 capability checks. Both engines
passed 36 independent standards profiles and 79 negative cases each.
In the local signed staging fixture 172 of 173 chunks across 40 assets
were written. Rank 30 refused runtime-capabilities.json. The integrity
checks rejected truncation and 16 other changes.

The [attachment replay](json-headers-measurement.json) replaced only the
two pending evidence bodies. The escaped witness and transcript used
20,943 and 8,592 bytes. The 8,381,000-byte copy left 7,607 bytes free.
This is 6,652 more than on the parent. Both engines still refused
ranks 30 and 32 with zero admitted profiles. No distribution was signed.

### Signed negative submissions on both measured builds

The measurement runner also exercises verifySubmission on the original
peer-address image and the shared-header image. A fresh disposable
maintainer signs each final byte sequence and its observation digests.
The test authenticates the signature before checking the expected
refusal with allPassed telemetry set to true. Each report lists all
12 refusals under refusedSigned. For each body the tests cover an
empty object, pending evidence, a failed check, a stale kernel and a
contradiction. The other two cases use an explicit failed capability
count and the exact measured pair with runtime.accepted false.

The local directory and capability replay input do not establish
publisher trust or independent hosted vector coverage. No private key,
signature or signed distribution is retained.

### Effect routing with shared response headers

For [the routed variant](https://github.com/afflom/prism-console/blob/10c5d243/docs/evidence/authority-sites.md#private-reads-and-delegated-verification-in-the-effect-model),
use `routed-headers` in the same measurement commands. The
[pending image](routed-headers-review.json) is 6af1e036 and does not
include text.present or the custody changes. The private staging fixture
verified 173 signatures for 40 assets. Rank 30 refused the runtime
declaration and 172 writes succeeded. Truncation and 16 other mutations
failed. The capability replay rejected 21 changes and reported only
runtime.accepted failed.

The [measured pair](routed-headers-measurement.json) occupied 8,380,777
bytes including the rest of the candidate and left 7,830 available.
Both engines passed 36 independent profiles and 79 negative checks each.
The materialized copy still failed ranks 30 and 32. All 12 signed
negative submissions failed despite success telemetry.

### Successor policy and authority staging

With the [successor and partition builds](https://github.com/afflom/prism-console/blob/ec4e0ae/docs/evidence/authority-sites.md#successor-attachment-policy)
available under build/dispatch-model/build, select `successor-policy`
or `authority-parts` in the measurement commands above. The former
is a negative control. With signed staging it stops on browser chunk
index 5, ending in a partial authority. The latter keeps the complete
name in the next part. Both use the same publisher checks.

To repeat the Chromium control use the existing independent child and
stable activation verifier from the served-successor rehearsal.

```sh
node tests/served-successor.mjs build/successor-policy.json "$child" "$stable" --successor-policy
node tests/served-successor.mjs build/authority-parts.json "$child" "$stable" --authority-parts
```

Each controller reached one disposable signer, rejected six receipt
substitutions and refused 21 of 23 attachment requests. The separate
398-record rehearsal checked the synthetic queue and rejected a pending
digest and missing head. This does not authorize a real signer.

Signed staging of 91c8d15c in the isolated fixture verified all 173
signatures for 40 assets. Only rank 30 refused a write. Three additional
signed controls carried a truncated authority, a lookalike and a private
name. The publisher refused all three before any write.

The [pending image](authority-parts-review.json) and
[measured pair](authority-parts-measurement.json) show 8,387,661 bytes
with both bodies and 946 free. The full run timed out during observation
under concurrent load. Repeating factor-observe with the same fixture
reports, pins and deadlines completed. Both engines passed 36 profiles
and 79 negative checks each. The capability transcript still reports
runtime.accepted failed. The materialized copy failed ranks 30 and 32
with zero verified results. All 12 signed negative submissions failed
even with successful telemetry.

### Identity observation controls

Select `identity-observations` to replay the
[99642ea5 review](identity-observations-review.json). This predates
the late receipt change fix on #8 and is retained for comparison.
The [measurement](identity-observations-measurement.json) used 8,348,758
bytes, leaving 39,849 after both bodies. On each engine 36 positive
and 79 negative profile checks passed. Of 173 signed parts only the
runtime declaration failed staging. The transcript failed runtime.accepted,
the copy failed ranks 30 and 32, and all 12 signed negative submissions
failed despite successful telemetry.

### Directory and handoff transaction

Select `directory-transaction` for the [36d25810 review](directory-transaction-review.json)
and [measurement](directory-transaction-measurement.json). The first two
observation attempts timed out under load. Replaying the same probes
with dedicated CPU time and unchanged deadlines completed. Each engine
passed 36 positive and 79 negative checks. Both evidence bodies together
bring the copy to 8,358,662 bytes, leaving 29,945. Of 174 signed parts,
173 were written. The runtime declaration failed. The staging checks
also rejected 16 mutations, truncation and three signed name violations.
The transcript still fails runtime.accepted, the materialized copy fails
ranks 30 and 32 with zero verified results, and 12 signed negatives fail
even with successful telemetry.

With `--directory-transaction`, the served successor test used the
independent 821b46ac child and disposable signing keys. Chromium made
23 attachment requests with 21 refusals. Six receipt substitutions
failed. The synthetic 398-record queue tested the receiver only.

### Combined editor and transaction build

Select `transaction-editor` to replay the [263051a0 review](transaction-editor-review.json)
and [measurement](transaction-editor-measurement.json). Both engines
checked 35 advertised capabilities across 11 checks and refused
21 mutations. Each passed 36 positive and 79 negative profile checks.
Both bodies bring the copy to 8,371,792 bytes, leaving 16,815. Adding
the editor cost 13,130 bytes relative to 36d25810.

Staging wrote 173 of 174 signed parts, rejecting the runtime declaration.
Sixteen mutations failed. The capability transcript failed runtime.accepted.
The copy failed ranks 30 and 32 with zero verified results. All 12
signed negatives failed even with successful telemetry. A separate
`--transaction-editor` Chromium rehearsal against the independent
821b46ac child refused 21 of 23 attachment requests and six substituted
receipts. Its 398-record queue used disposable signatures. Neither run
provides release authorization.

### Issuer request model

Select `issuer-requests` for the [493f4ccd review](issuer-requests-review.json)
and [measurement](issuer-requests-measurement.json). Both engines passed
36 profiles and 79 negative checks each. Including the two evidence
bodies used 8,374,172 bytes with 14,435 remaining. The runtime
declaration was the only refusal among 174 signed parts. The transcript
failed runtime.accepted, and the copy failed ranks 30 and 32 with
zero verified results. All 12 signed negative submissions failed.
The disposable browser rehearsal refused 21 of 23 attachment requests
and six receipt changes. The 398-record queue was synthetic.

### Issuer profile with assistant registration

Select `issuer-registration` for the [d119b883 review](issuer-registration-review.json)
and [measurement](issuer-registration-measurement.json). Both engines
passed 36 positive and 79 negative checks each. The combined copy
used 8,376,356 bytes, leaving 12,251. Staging wrote 173 of 174 parts
and refused the runtime declaration. The transcript failed runtime.accepted.
The copy failed ranks 30 and 32, with zero verified results. All 12
signed negatives failed. The synthetic browser rehearsal rejected
21 of 23 attachment requests and six substituted receipts.

### Combined browser checks

Select `issuer-browser-checks` for the [5f55d2ca review](issuer-browser-checks-review.json)
and [measurement](issuer-browser-checks-measurement.json). Native and
portable each passed 36 positive and 79 negative checks. With both
bodies the copy used 8,378,002 bytes, leaving 10,605. Staging wrote
173 of 174 signed parts and refused the runtime declaration.
The capability replay checked 35 advertised capabilities and rejected
21 mutations. The transcript failed runtime.accepted. Ranks 30 and 32
failed with zero verified results. The synthetic 398-record rehearsal
rejected 21 of 23 attachment requests and six receipt substitutions.

### Review against the promoted graph parent

Select `live-version` for the [4381b081 review](live-version-review.json)
and [measurement](live-version-measurement.json). The combined copy
used 8,379,122 bytes with 9,485 remaining. Each engine passed 36 positive
and 79 negative checks. Staging wrote 173 of 174 signed parts and refused
the runtime declaration. The capability transcript failed runtime.accepted.
The two-body copy failed ranks 30 and 32 with zero verified results.
All 12 signed negative submissions failed. The 398-record synthetic
rehearsal rejected six receipt changes and 21 of 23 attachment requests.

### Continuity across a graph promotion

Select `live-continuity` for the [f56572cc review](live-continuity-review.json)
and [measurement](live-continuity-measurement.json). Both engines passed
36 positive and 79 negative checks. The combined copy used 8,380,726
bytes, leaving 7,881. Staging accepted 173 of 174 signed parts, refused
the runtime declaration and caught 16 alterations. The capability
transcript failed runtime.accepted. Ranks 30 and 32 failed with zero
verified results. All 12 signed negative submissions failed. The
398-record synthetic rehearsal refused six receipt substitutions and
21 of 23 attachment requests. None of these checks authorize release.

### Worker preview and offline title

Select `edge-response` for the [51b916f5 review](edge-response-review.json)
and [measurement](edge-response-measurement.json). Both engines passed
36 positive and 79 negative checks. The combined copy used 8,384,978
bytes with 3,629 left. Staging wrote 174 of 175 signed parts and
refused the runtime declaration. All 16 staging alterations failed.
The capability report covered 35 advertised capabilities and rejected
21 substitutions. The transcript failed runtime.accepted. Ranks 30 and
32 failed with zero verified results and all 12 signed negative cases
failed. The synthetic 398-record rehearsal rejected 21 of 23 attachment
requests and six receipt changes. The [installed child replay](installed-successor-check.md)
uses independent signed observations on different bytes.

### Combined platform and compiler comparisons

Use the measurement procedure above with each image name. Both
engines passed 36 positive and 79 negative standards checks per build.
The independent capability comparison covered 11 checks on each engine,
35 advertised capabilities and 21 rejected substitutions.

| Image | Both bodies in bytes | Remaining bytes | Fixture writes / signatures |
|---|---:|---:|---:|
| [catalog-locals](catalog-locals-review.json) [6f268302](catalog-locals-measurement.json) | 8,378,404 | 10,203 | 174 / 175 |
| [combined-live](combined-live-review.json) [6d0bb02f](combined-live-measurement.json) | 8,325,802 | 62,805 | 173 / 174 |

Both transcripts failed runtime.accepted. Both copies failed ranks
30 and 32 with zero verified results. Each fixture refused the runtime
declaration, 16 staging alterations and 12 signed negative submissions.
The synthetic successor rehearsal used 398 records on each build,
rejected six changed receipts and refused 21 of 23 attachment requests.
Those records describe the simulated attachment exercise only.

The [installed worker comparison](installed-successor-check.md) stopped
at the first refusal on the unsealed combined preview, after 96 writes.
No later missing receipts are counted as independent failures. Neither
candidate is ready for release.

### Combined account display and browser probes

Use the measurement procedure with combined-account-views from
[#8](https://github.com/afflom/prism-console/blob/54c0e8f/docs/evidence/account-views.md).
The [review](combined-account-views-review.json) and
[measurement](combined-account-views-measurement.json) pin 5a7c0e23.
Both evidence bodies fit in 8,338,142 bytes with 50,465 bytes left.
Both engines completed 36 positive and 79 negative standards checks.
The capability review checked 35 advertised capabilities and refused
21 substitutions. The transcript still failed runtime.accepted.

Rank 30 and rank 32 refused the two-body copy. No result verified,
and all 12 signed negative cases were refused. The staging fixture
recorded 173 writes for 174 signatures and rejected 16 mutations.
The synthetic successor rehearsal checked 398 signed records, six
receipt substitutions and 21 refusals across 23 attachment requests.
The [installed check](installed-successor-check.md) reports the separate
first refusal. These measurements do not authorize release.

### Issuer transport with both evidence bodies

Use the measurement procedure above with `PRISM_MEASURE_IMAGE=issuer-transport`
and e78f20a3 from #8. The [review](issuer-transport-review.json) pins the
pending image. The [measurement](issuer-transport-measurement.json)
binds the witness and transcript to the same subject. The isolated
bridge.test installation has different bytes and was excluded.

| Check | Result on e78f20a3 |
| --- | --- |
| Standards on native and portable | 36 positive and 79 negative cases each |
| Capability transcript | 35 capabilities and 21 mutations refused, runtime.accepted failed |
| Staging fixture | 174 signatures, 173 writes, 16 mutations refused |
| Image with both bodies | 8,345,883 bytes with 42,724 remaining |
| Local admission | Ranks 30 and 32 refused, zero verified, 12 signed negative cases rejected |

The [installed worker](installed-successor-check.md#issuer-transport-staging)
stopped after 96 writes. The [receiver comparison](https://github.com/afflom/prism-console/blob/7adfa85/docs/evidence/stable-release.md#issuer-transport-receiver-comparison)
counts 395 parts plus one head on the pending input and 12 inline
records for the compact transport. Both paths require the runtime
declaration.

In the separate `tests/served-successor.mjs --issuer-transport`
rehearsal, e78f20a3 supplied the controller. The 398 signed records
came from 197b975a with two fixture bodies attached. The pending
control was 821b46ac. Chromium refused six receipt substitutions and
21 of 23 attachment requests. The rehearsal supplies no signature or
approval for e78f20a3.

### Independent runtime declaration on e78f20a3

The [six reports](issuer-transport/) and [review index](issuer-transport-index.json)
bind the issuer candidate and its worker to the browser requests, both engines,
and the three-generation runs with and without isolation. The browser submitted
158 forms and 42 direct edits. Both engines reproduced all 42 outputs for the
installed workspace and checked nine targets. The isolated run denied source
reads and subprocesses and attempted no fetches.

From this branch's build/dispatch-model, set BRIDGE to the absolute
build/dispatch-model directory at #8 commit 50c7552 containing
build/issuer-transport.json. Run the first command to use the saved observations.
The second command additionally compares a fresh #8 declaration, after running
the successor suite with the same Node 24.22.3 and Chromium 156.0.8078.79.

```sh
node tests/issuer-declaration.mjs "$BRIDGE"
node tests/issuer-declaration.mjs "$BRIDGE" "$BRIDGE/build"
```

The review replaces both runtime flags from the observations and classification,
recomputes modelKappa and compares the entire serialized declaration. The
other fields come from the source model. The resulting 4,205 bytes have SHA-256
`a6ba195aa2850eeb71aefb48fb12582520097d7dba3aad0e6f6843ca5a781672`.
They match the served asset. Each positive claim fails separately at
`decisions.counts.modelTargetCallbacks` with 481 unresolved callbacks under
that verifier, despite 832 modeled functions and zero inherited handlers.
Dropping a form, direct edit or child-process denial fails even with recomputed
report pins. These are negative controls. The measured capability remains
`runtime.accepted=false` and admission still refuses ranks 30 and 32.

### Signed staging after the readback correction

The original ordered browser d020162a stopped at part 7 of 10 of
`/manager-app.js` with BRITTLE_ADMISSION_PATTERN_FORBIDDEN. On the
[corrected browser](https://github.com/afflom/prism-console/blob/220e242/docs/evidence/journey-readback.md)
the native and portable builds both produced c02bcefe, 8,348,095 bytes.
Each accepted all 15 JavaScript parts and passed 86 independent checks.

Use the ordered-readback.json output from #8 in build/dispatch-model/build.
Run from build/dispatch-model with the contributor dependencies installed.

```sh
export PRISM_MEASURE_IMAGE=ordered-readback
node tests/factor-probes.mjs --measurement transactions
node tests/staging-integrity.mjs --measurement
```

The isolated fixture checked 174 signatures for 40 non-evidence assets
and recorded 173 writes. Only runtime-capabilities.json was refused,
at rank 30. The independent replay rejected truncation and 16 other
mutations. No installed ledger, release signature or promotion was used.

### Shared browser measurement

Use the [51a56416 build](https://github.com/afflom/prism-console/blob/f7065f7/docs/evidence/shared-browser.md).
This replay used #8 f3cacf2, #27 36b892e, #34 e5e0f42 with the added
measurement row, and #38 7adfa85. I independently rebuilt the image from
0f1db844 through c02bcefe with both engines. I also recovered identical
bytes with [the fixture on #27](https://github.com/afflom/prism-console/blob/5887ce8/build/dispatch-model/tests/shared-browser-fixture.mjs).
The fixture's b2414887 installation has a different origin and kernel.
Its results cannot stand in for measurements on 51a56416.

Run in build/dispatch-model with the locked dependencies, contributor
transcript, Chromium and the catalog-pinned wasm-tools binary. For a
checkout of #27 at 5887ce8, `node tests/shared-browser-fixture.mjs` restores
build/shared-browser.json. Copy only that file to #34's build directory.

```sh
export PRISM_MEASURE_IMAGE=shared-browser
node tests/capability-transcript-review.mjs "$PRISM_MEASURE_IMAGE"
node tests/release-image-review.mjs "$PRISM_MEASURE_IMAGE"
node tests/factor-probes.mjs --measurement transactions issuer navigation onboarding factor-observe
node tests/staging-integrity.mjs --measurement
node tests/measurement-witness.mjs
```

The [pending review](shared-browser-review.json) covers the 8,349,029-byte
distribution. Both engines checked 15 script chunks before the signed
fixture. On 40 non-evidence assets the fixture verified 174 signatures,
recorded 173 writes and refused the runtime declaration. The independent
review refused a truncated asset and 16 other changes. The capability
run exercised 11 checks on both engines, inventoried 35 advertised
capabilities and rejected 21 substitutions. Only runtime.accepted failed.

The [measurement](shared-browser-measurement.json) records 36 positive
and 79 negative standards cases per engine. Both engines agreed on their
records digest. The two evidence bodies have 39,992 bytes available,
including the 414 bytes occupied by placeholders. The measured witness
uses 20,943 escaped bytes and the transcript uses 8,592. The in-memory
copy is 8,378,150 bytes, leaving 10,457. The comparison allowed changes
only to those two bodies. Rank 28 cleared. Ranks 30 and 32 still refused,
and all 12 signed local counterexamples failed despite success telemetry.
Independent reassembly produced SHA-256
`a2cfd15fc2d281bf5f2e1ec4999b1074275d7641243f81adabf762c9ebe4cac4`
for the refused copy. Adding one trailing space failed the comparison.
No publisher approval or activation was attempted.

### Independent declaration on the shared browser

The [index](shared-browser-index.json) binds [six observations](shared-browser/)
to the distribution 51a56416 and its worker 0f186d78. From this branch's
build/dispatch-model, point BRIDGE at the build/dispatch-model directory
of #8 at b5d8a15. Place the [candidate from #27](https://github.com/afflom/prism-console/blob/5887ce8/docs/evidence/browser-journeys.md#shared-browser-installation-and-provider-checks)
in its build directory. To check the saved reports, run

```sh
node tests/issuer-declaration.mjs --shared-browser "$BRIDGE"
```

For a fresh replay, use Chromium 156.0.8078.79 and Node 24.22.3. Set GEN to
tests/self-generation-engines.mjs from #36 at ced7b69, SHA-256
`feba889df11049f78a3756af0fe0aa96675ea6e838c2c84aab1faf048ff7b844`.
Use absolute paths for BRIDGE and GEN. Set CHROMIUM to the browser executable.

```sh
(
  set -e
  cd "$BRIDGE"
  export NODE_OPTIONS=--max-old-space-size=2950
  image=build/shared-browser.json
  digest=51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb
  edge=0f186d783c753999e2e18f3cc126cf57c995801a5f6529fdd89cdd7fa8654bf9
  set -- "--successor=$image" "--image-pin=$digest" "--edge-pin=$edge"
  node tests/compiler-service-browser.mjs --bindings "$@"
  node tests/compiler-service-browser.mjs --direct "$@"
  node tests/runtime-isolation.mjs "$@"
  node tests/runtime-lineage.mjs "$GEN" "$@"
  node tests/isolated-generations.mjs "$@"
  for report in bindings fields isolation
  do
    pin=$(sha256sum "build/review-$digest-$report.json" | cut -c1-64)
    set -- "$@" "--$report-pin=$pin"
  done
  node tests/integrated-runtime.mjs "$@" --reports=build
  set -- "--successor=$image" "--image-pin=$digest" "--edge-pin=$edge" --reports=build --index=build/shared-review-index.json
  node tests/index-successor.mjs "$@"
  node tests/runtime-admission.mjs "$@" --index-pin=df1a0f4980ccbae7ee4a10133bfa9b123ff0ef81c998369b792554f1da54cb09
)
node tests/issuer-declaration.mjs --shared-browser "$BRIDGE" "$BRIDGE/build"
```

Chromium submitted 158 bindings covering 1,011 options and all 42 direct
edits. Native and portable compilation each reproduced 42 outputs and
nine targets. Both engines agreed on three generations, 51a56416,
b5dff210 and 5346fd63. The isolated process denied all three source
reads and subprocess creation and attempted no fetches.

The 832 modeled functions have no inherited handlers. At b5d8a15 the
independent classifier still found 467 application callbacks and 569
generic callbacks. Both runtime flags remain false. The independently
derived 4,205-byte declaration matched the served asset exactly, SHA-256
`a6ba195aa2850eeb71aefb48fb12582520097d7dba3aad0e6f6843ca5a781672`.
Re-pinning altered observations and turning on either flag failed.
The matching measurement still refuses ranks 30 and 32.

### Combined editor and worker size rehearsal

Use [#8 at 791da66](https://github.com/afflom/prism-console/commit/791da66) for BRIDGE.
This checks whether the optional stream collection, editor flows, edge
dispatch and namespace refresh can fit with both measured documents.
The build still has the populated drawer defect. It predates the separate
stage ordering change. Keep it out of hosted selection and promotion.

Supply the pinned stream-collection, editor-flows and edge-dispatch images
in BRIDGE/build. The builder checks their complete digests. It compares
the worker bytes and the three runtime models with the individual builds
and checks the emitted refresh function against its reviewed digest.
Two procedures produced the same 8,372,424 bytes on both engines.
The first applied the namespace correction to an intermediate build
`cc7940f2`. The command below folds the correction into the editor and
worker build directly.

Use the same dependencies, contributor transcript and tools as the shared
browser measurement. Run from #34's build/dispatch-model directory with
BRIDGE set to the absolute path of #8's build/dispatch-model directory.

```sh
export PRISM_MEASURE_IMAGE=guarded-capacity
node --max-old-space-size=2520 tests/guarded-capacity.mjs "$BRIDGE"
node --expose-gc --max-old-space-size=2640 tests/stage.mjs --bundle build/guarded-capacity.json
node tests/capability-transcript-review.mjs "$PRISM_MEASURE_IMAGE"
node tests/release-image-review.mjs "$PRISM_MEASURE_IMAGE"
node tests/factor-probes.mjs --measurement transactions issuer navigation onboarding factor-observe
node tests/staging-integrity.mjs --measurement
node tests/measurement-witness.mjs
```

The expected final result is a refusal for insufficient space. All measurements
refer to SHA-256 `9bea12a5b8d2fcd1dc9ff1d1d696eda5f2dc425c866ac54a3ec387f45910db75`.

| Serialized item | Bytes |
| --- | ---: |
| Candidate including two placeholders | 8,372,424 |
| Replaceable placeholders | 414 |
| Space available for both documents | 16,597 |
| Projected standards witness | 20,943 |
| Capability transcript | 8,592 |
| Copy with both measured bodies | 8,401,545 |
| Excess over 8,388,607 | 12,938 |

The witness alone exceeded the available space by 4,346 bytes.
Replacing only the two body strings in memory and serializing the copy
independently confirmed the shortfall. The measured witness SHA-256 was
`d7afd1ed91b6b6b11e6d4c3da9c5d4c588f34fb75f9456250f98951ae334c95c`
and the transcript SHA-256 was
`959339416a1bba4bc155a78df102f811a152c3ab15f72dce3b493eded12f39db`.
These sizes apply only to this rehearsal. Measure each successor with fresh
evidence before drawing conclusions about release fit.

Each engine checked 15 script parts, passed 86 stage checks and agreed on
36 positive and 79 negative standards cases. Both produced records digest
`blake3:f990fb0677c06d7228a7d5d0dc720d3e9ec3c4ea02996b499c976fd052aa5719`.
The capability check covered 35 advertised capabilities and refused 21
mutations. Only `runtime.accepted` failed among the 11 checks. Before
evidence replacement, ranks 28, 30 and 32 refused. The isolated receiver
verified 174 signatures, recorded 173 writes and refused the runtime
declaration. No signed submission or admission of the oversized copy
was attempted.

### Combined browser after the kernel size change

Use the [combined browser](https://github.com/afflom/prism-console/blob/caf0876/docs/evidence/combined-browser.md)
from #8 at f6c6880. The exact bundle is
`72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800`.
Both engines reproduced that input. The [independent assembly](https://github.com/afflom/prism-console/blob/83762ed/docs/evidence/combined-assembly.md#ordered-browser-with-the-editor-worker-and-smaller-template)
also matched all 42 assets.

With the same dependencies, contributor transcript and tools as the shared browser
measurement, copy the exact input to build/combined-browser.json in build/dispatch-model
and run the following commands there.

```sh
export PRISM_MEASURE_IMAGE=combined-browser
node tests/capability-transcript-review.mjs "$PRISM_MEASURE_IMAGE"
node tests/release-image-review.mjs "$PRISM_MEASURE_IMAGE"
node tests/factor-probes.mjs --measurement transactions issuer navigation onboarding factor-observe
node tests/staging-integrity.mjs --measurement
node tests/measurement-witness.mjs
```

| Serialized item | Bytes |
| --- | ---: |
| [Input with pending evidence](combined-browser-review.json) | 7,996,987 |
| Existing bodies removed | 414 |
| Escaped standards witness | 20,943 |
| Escaped capability transcript | 8,592 |
| [Measured copy](combined-browser-measurement.json) | 8,026,108 |
| Remaining under 8,388,607 | 362,499 |

Native and portable runs agreed on 36 positive and 79 negative standards cases.
The capability replay checked 35 advertised capabilities and rejected 21 mutations.
Of the 11 checks, only `runtime.accepted` failed. The isolated ledger verified
169 signatures across 40 non-evidence assets and recorded 168 writes. It refused
the runtime declaration. The staging review rejected 16 altered observations.

Before replacing the two bodies, ranks 28, 30 and 32 refused. On the measured copy
rank 28 cleared. Rank 30 reported `HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN` and
rank 32 reported `NON_GRAPHICAL_AUTHORING_FORBIDDEN`. The issuer rejected all
12 locally signed negative cases, including the measured pair with successful
telemetry. Neither the copy nor its fixture signatures authorize a release.
Recompute the documents on any changed distribution.

### Independent declaration on the combined browser

The [index](combined-browser-index.json) binds [six reports](combined-browser/)
to 72effce9 and its worker 0e277d9e. Use the dispatch-model directory of
#8 at d79e22b as BRIDGE. Restore the candidate using #27's
`node tests/shared-browser-fixture.mjs --combined-browser` and place
combined-browser.json under BRIDGE/build. From this branch's
build/dispatch-model check the saved reports with

```sh
node tests/issuer-declaration.mjs --combined-browser "$BRIDGE"
```

For a fresh replay, use Chromium 156.0.8078.79 and Node 24.22.3. Set GEN to
tests/self-generation-engines.mjs from #36 at ced7b69, SHA-256
`feba889df11049f78a3756af0fe0aa96675ea6e838c2c84aab1faf048ff7b844`.
Use absolute paths for BRIDGE and GEN. Set CHROMIUM to the browser executable.

```sh
(
  set -e
  cd "$BRIDGE"
  export NODE_OPTIONS=--max-old-space-size=2950
  image=build/combined-browser.json
  digest=72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800
  edge=0e277d9e9e62c785f3f595bd35a9658fa65b6cf00b8963dfc9105246cf9aa727
  set -- "--successor=$image" "--image-pin=$digest" "--edge-pin=$edge"
  node tests/compiler-service-browser.mjs --bindings "$@"
  node tests/compiler-service-browser.mjs --direct "$@"
  node tests/runtime-isolation.mjs "$@"
  node tests/runtime-lineage.mjs "$GEN" "$@"
  node tests/isolated-generations.mjs "$@"
  for report in bindings fields isolation
  do
    pin=$(sha256sum "build/review-$digest-$report.json" | cut -c1-64)
    set -- "$@" "--$report-pin=$pin"
  done
  node tests/integrated-runtime.mjs "$@" --reports=build
  set -- "--successor=$image" "--image-pin=$digest" "--edge-pin=$edge" --reports=build --index=build/combined-review-index.json
  node tests/index-successor.mjs "$@"
  node tests/runtime-admission.mjs "$@" --index-pin=ea1ed1f199d15a3adbcd87fc52eb9b58059eeca599c00ee7f4da87c6ff302ec4
)
node tests/issuer-declaration.mjs --combined-browser "$BRIDGE" "$BRIDGE/build"
```

The saved and fresh runs matched. Chromium submitted 158 bindings covering
1,011 options and 42 direct edits. Both engines reproduced 42 outputs,
nine targets and three generations (72effce9, 93151f2c, c2df5946).
Isolated execution denied three source reads and subprocess execution
and attempted zero fetches. The inventory had 832 modeled functions,
no inherited handlers, 717 generic callbacks and 328 open callbacks.

The declaration remained 4,205 bytes with SHA-256
`a6ba195aa2850eeb71aefb48fb12582520097d7dba3aad0e6f6843ca5a781672`.
Each attempt to assert either flag prematurely failed. The measured
runtime.accepted result remains false and ranks 30 and 32 still refuse.
No production installation or new publisher verdict is claimed.

## Enrollment parent measured with both documents

**Refused in isolation.** This is the unbound reader-reset image at
[432521c](https://github.com/afflom/prism-console/blob/432521c/docs/evidence/stage-ports.md),
SHA-256 `ae4a084b4742f75bac480a939b57bee43378178a3391f521d3f2d2d9ccb5c241`.
No observation from the private revision fixture 4fb5dfd8 or later
reader variants is included. The following are measured bodies for
reproducing the refusal, with no publisher signature or release approval.

| Exact document | SHA-256 |
| --- | --- |
| [Runtime declaration](reader-reset/runtime-capabilities.json) | `a6ba195aa2850eeb71aefb48fb12582520097d7dba3aad0e6f6843ca5a781672` |
| [Standards witness](reader-reset/standards-conformance-witness.json) | `1361d6f8f033129ce7aecf794a5c719c69caf9a5cf8d1ba5419e2a41ad51c095` |
| [Capability transcript](reader-reset/capability-conformance-transcript.json) | `9ffc277d2fa752fbfd8f44bf9e8121b4d65536ea6dd9151e2547012805f2cbba` |

Repeat the combined browser measurement commands above with
`PRISM_MEASURE_IMAGE=reader-reset` and build/reader-reset.json.
The witness and transcript are written under build with the image name
as prefix. The [input](reader-reset-review.json) was 8,032,509 bytes.
Removing 414 bytes of placeholders and adding 20,943 and 8,592 escaped
bytes produced the [measured copy](reader-reset-measurement.json) at
8,061,630 bytes, with 326,977 bytes remaining.

Native and portable agreed on 36 positive and 79 negative standards cases.
Of 11 capability checks covering 35 advertised capabilities, only
`runtime.accepted` failed. All 21 mutations were refused. On 40 assets
the fixture recorded 171 signatures, 170 writes, one refusal and 16
rejected changes. The two documents cleared rank 28. Ranks 30 and 32
still refused. All 12 signed local negative cases failed admission.

### Enforced predicates and local evidence

Both ranks require `inPrismRuntimeComplete` to be true. Rank 32 also
requires `graphicalAuthoringOnly` to be true. These are the only failed
equality checks in the image's rule table. The minimum lengths pass.
The error at rank 30 is HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN even though
`hostToolchainRequired` is already false. Rank 32 returns
NON_GRAPHICAL_AUTHORING_FORBIDDEN. The publisher imposes no callback count.

The local declaration check blocks both claims while application decisions
remain unresolved. All observed graphical controls worked. They do not
cover changing the emitted reader's launch branch. In this image
`runtime.browsing.reader.launch` supplies a predicate, while
`renderBrowserSurface` selects the app tab and calls
`openPersonalAppStage` in JavaScript. The later reader-actions variant
moves that choice into an ordered model. The unbound parent also predates
the [reader identity fixes](https://github.com/afflom/prism-console/blob/ac40368/docs/evidence/stage-ports.md#check-the-navigation-owner-independently-of-the-drawer).
A completed build in isolation does not resolve those display faults.

The replay prints counts for all 15 open groups. The following ownership
breakdown directs review. Counts include helpers that may be generic.

| Review area | Open sites | Decisions or host interfaces to check |
| --- | ---: | --- |
| Home, streams, reader | 72 | Pin ownership, stream normalization, reader launch, app events |
| Custody, delegation and account | 103 | Local key access, account effects and readback |
| Editor and rebuild | 48 | Compiler invocation, workspace editing and presentation |
| Interoperability and browser probes | 39 | Test sequence and sample selection |
| Interaction handlers | 20 | Event registration and action dispatch |
| Issuer, interop and edge | 33 | Identity exchange, projection, previews, kernel entry and bootstrap |

### Independent declaration on the enrollment parent

The [index](reader-reset-index.json) binds [six reports](reader-reset/)
to ae4a084b and its worker 0e277d9e. Use the dispatch-model directory of
#8 at 432521c as BRIDGE. Restore the candidate using #27 at dff5875 with
`node tests/shared-browser-fixture.mjs --reader-reset` and place
reader-reset.json under BRIDGE/build. From this branch's
build/dispatch-model check the saved reports with

```sh
node tests/issuer-declaration.mjs --reader-reset "$BRIDGE"
```

For a fresh replay, use Chromium 156.0.8078.79 and Node 24.22.3. Set GEN to
tests/self-generation-engines.mjs from #36 at ced7b69, SHA-256
`feba889df11049f78a3756af0fe0aa96675ea6e838c2c84aab1faf048ff7b844`.
Use absolute paths for BRIDGE and GEN. Set CHROMIUM to the browser executable.

```sh
(
  set -e
  cd "$BRIDGE"
  export NODE_OPTIONS=--max-old-space-size=2950
  image=build/reader-reset.json
  digest=ae4a084b4742f75bac480a939b57bee43378178a3391f521d3f2d2d9ccb5c241
  edge=0e277d9e9e62c785f3f595bd35a9658fa65b6cf00b8963dfc9105246cf9aa727
  set -- "--successor=$image" "--image-pin=$digest" "--edge-pin=$edge"
  node tests/compiler-service-browser.mjs --bindings "$@"
  node tests/compiler-service-browser.mjs --direct "$@"
  node tests/runtime-isolation.mjs "$@"
  node tests/runtime-lineage.mjs "$GEN" "$@"
  node tests/isolated-generations.mjs "$@"
  for report in bindings fields isolation
  do
    pin=$(sha256sum "build/review-$digest-$report.json" | cut -c1-64)
    set -- "$@" "--$report-pin=$pin"
  done
  node tests/integrated-runtime.mjs "$@" --reports=build
  set -- "--successor=$image" "--image-pin=$digest" "--edge-pin=$edge" --reports=build --index=build/reset-review-index.json
  node tests/index-successor.mjs "$@"
  node tests/runtime-admission.mjs "$@" --index-pin=cd6d1fb4487bb8f8fa92effc4ed568fd58a7cef453a3973264415c45c158217b
)
node tests/issuer-declaration.mjs --reader-reset "$BRIDGE" "$BRIDGE/build"
```

The saved and fresh runs matched. Chromium submitted 158 bindings covering
1,011 options and 42 direct edits. Both engines reproduced 42 outputs,
nine targets and three generations (ae4a084b, 9c03bff8,d1d8abcb).
Isolated execution denied three source reads and subprocess execution
and attempted zero fetches. The inventory had 832 modeled functions,
no inherited handlers, 717 generic callbacks and 315 open callbacks.

The declaration remained 4,205 bytes with SHA-256
`a6ba195aa2850eeb71aefb48fb12582520097d7dba3aad0e6f6843ca5a781672`.
Each attempt to assert either flag prematurely failed. The measured
runtime.accepted result remains false and ranks 30 and 32 still refuse.
No production installation or new publisher verdict is claimed.

## Cutover boundary on d8319ec2

**Hold publication.** The unbound [combined reader and signing image](https://github.com/afflom/prism-console/blob/56533ac/docs/evidence/signing-flows.md#combine-signing-with-the-media-reader)
still declares both claims false. Its declaration has the same digest
a6ba195a as the prior measurement. No measurement or receipt from that
parent transfers. The hosted publisher decides admission. Counting
functions is a local review aid.

Place the exact image under build/dispatch-model/build/reader-signing.json.
From build/dispatch-model run `node tests/enrollment-boundary.mjs`.
This check pins the image, checks the named service and flow definitions
and executes the emitted handoff input guards. The table separates
definition checks from end-to-end observations.

| Operation | In the pinned image | Boundary still to verify |
| --- | --- | --- |
| Enrollment | account.enrollment, account.authenticate and account.verifiedIdentity | Provider response and persistent credentials are environment inputs. Chromium locally recovered a non-exportable key on this build. That does not prove new hosted enrollment. |
| Organization authority | namespace.authority, authority.canMaintain and authority.ownsKey | A live subject, authoritative ledger and role assignment are necessary. No external authoring program was identified for these checks. |
| Delegated MCP editing | delegation.verify, agent.revisionAccess, agent.permit and agent.workspace | A client transports edits and a scoped grant. The available test driver supplies operations. No evidence here proves the founding team's delegation. |
| Private resume | The editor's attach flow reopens by reference and expected source. The storage model provides draft.open and draft.seal. | A durable private ledger and a fresh authorized session are required. The earlier team installation exercised another image. |
| Generation | prism_compile with rebuild_workspace, compiler.emitProgram, compiler.portableTables, compiler.planeProgram and compiler.assembleImage | Both engines reproduced the unbound build. JavaScript supplies the host environment. No workstation compiler is identified in the build flow. The migration script that composed this parent is a separate source transformation. |
| Review | The browser reopens the checkpoint, replays the resident compiler and compares the manifest and bytes. release.review and release.approval are present. | An independent reviewer, current parent, signed candidate and trusted ledger are still required. |
| Submission | The signing flow checks the parent and version, checks the graph, then stages the release. | The workspace handoff consumes a separate graph batch. Submission also requires an authenticated independent evidence service. |

### What the user must author

The Studio controls can produce a batch in studio-payload-input. The
workspace action reads the separate workspace-operations text input.
The handoff model trims that input, requires it alongside the summary
and parses it. The compiler projects context.operations separately
from the checkpoint's editor operations. An ordinary graph submission
can construct a create operation from a draft model. That fallback
does not populate this earlier handoff input.

The test executes the served editor instructions and guards. Whitespace,
malformed JSON and an empty array all fail. A supplied nonempty array
passes the input guard only. It has no Testnet verdict or approval.
The current test in #8 fills the field with serialized operations.
Before claiming a graphical workflow, demonstrate a fresh Studio batch
entering the workspace without hand-authored JSON, including a changed
preview and a second confirmation. A gap between two browser fields
does not imply that an external compiler was used.

### Where the publisher is needed

Both evidence documents are pending. The emitted checkedGraphOperations
calls attachSuccessor with the replay ledger. That function looks up
the exact parent, subject and bundle at /reviewed-successor and checks
the x-prism-ledger response. The endpoint name occurs in the source
and controller only. The [gateway](installed-successor-check.md) supplies
the independently approved pair. This is a required deployment binding.
It does not itself require a user to author code. The standalone image
cannot supply its own independent verdict. Neither an assumed response
nor successful progress telemetry suffices.

The 258 open sites can be reviewed by function group if the exact
implementations and captured variables match, the model inputs can
be varied independently, and tests reject mutations to the controls
or placement. The 36 signing and editor sites and 19 reader sites
already demonstrate this method. An unchanged function name alone
does not establish equivalence. The remaining 27 launch and event
callbacks still need independent assessment of parallel transport,
lookup fallback and reset selection. The other open groups likewise
remain subject to review. There is no blanket host exemption.

### Graphical batch transfer and confirmation

The [independent Studio observation](https://github.com/afflom/prism-console/pull/8#issuecomment-8008901466)
reports that Chromium transferred a typed upsert_concern batch through
the clipboard without hand-writing operations. A direct button would
save steps. The text field by itself is insufficient evidence that
external authoring is required.

The second half of tests/enrollment-boundary.mjs exercises the emitted
deskRun interpreter and the actual handoff, review and clear flows.
The transport, Testnet, pin, plan and display effects are controlled
fixtures. A change to any of the operations, summary, recovery value,
source or checkpoint replaced the review without sending the plan.
A stale form failed the preview check. Modifying the reviewed plan
failed the seal check and cleared the review. Only a second unchanged
confirmation reached the simulated send. This replay makes no external
request and does not report publisher acceptance.

### Independent successor decision on the combined signing reader

The [completed browser rehearsal](https://github.com/afflom/prism-console/blob/4aa10bf/docs/evidence/studio-handoff.md)
confirmed that the generated operations reached both reviews on d8319ec2.
Neither review wrote to the isolated ledger. A further confirmation saved
27 encrypted private parts. This resolves the graphical input question
for this route. No import button is required for this evidence.

The release remains blocked. In an isolated Chromium session the actual
attachment code requested its own unbound bytes using all three identifiers.

| Lookup field | Emitted value |
| --- | --- |
| parentRevision | `daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f` |
| reviewSubjectBlake3 | `blake3:fa0c12d650af035b419c2bfe9c2467044aff99289e5db940308310482392b948` |
| bundleSha256 | `d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0` |

The fixture returned 404 and attachment stopped. No independent approval
was available for this exact lookup. A different subject, parent or
rebuilt bundle needs its own lookup. A valid response requires the active
ledger, current reviewer directory, signed independent review, both
verified documents, matching hashes and final admission. The endpoint
returns the two body texts, never a replacement authorization flag.
A matching active maintainer passed the separate gateway access test.
Anonymous, revoked, contributor, foreign-origin and other-ledger cases failed.

Use the dependencies of the isolated successor controls above. Place the
unbound build at build/reader-signing.json and set CHILD to the historical
821b46ac fixture, STABLE to #38 at 132f0f2 and CHROMIUM to Chromium.
From this branch with its prepared disposable workspace run

```sh
node tests/enrollment-boundary.mjs
node tests/successor-access.mjs "$PWD"
node tests/publisher-gateway.mjs "$PWD/build/replay-bound/visible.json"
node tests/served-successor.mjs build/reader-signing.json "$CHILD" "$STABLE" --reader-signing
```

Of 24 attachment attempts 22 failed. The other two exercised historical
synthetic evidence on the same controller. The historical rehearsal
verified 398 signed fixture records and queue readback, refused six
receipt substitutions, an incorrect digest and a missing head. These
controls confer no approval on d8319ec2. No live request was made.

### Kernel imports and browser release policy on d8319ec2

With the exact unbound reader-signing.json under build, run
`node tests/reader-boundary.mjs` in build/dispatch-model with wasm-tools
1.258.0 on PATH. The compiled kernel imports 31 functions from uor_host.
Their order agrees with the kernel library. An independent list accounts
for all names as text, value, JSON, byte conversion, hash or clock
operations. Six changes to the import inventory fail. There is no
compiler, filesystem or process import. The names alone cannot establish
the behavior of the host implementations or the browser controller.

The test adds an export to an in-memory copy using the library's service
slot. Native and portable release.nextMinor agree with the emitted
releaseReview.graphTarget on 1.52.0, 1.53.9 and 2.99.8. The browser reads
the base and default from reviewProtocol.candidate. Its controller
library also enforces a floor and strict syntax, and computes later
targets in JavaScript. For 1.51.0 and v1.53.0 the browser refuses where
the isolated service returns 1.52.0 and 1.54.0 respectively. The service
alone is not the whole admission path. A synthetic 1.2147483647.0 produces
1.-2147483648.0 in the service and 1.2147483648.0 in the browser. This
is a difference in arithmetic domains, outside the current upgrade.

A reviewer can therefore account for the primitive imports together
while still requiring a separate decision about the browser's release
policy. The latter cannot be inferred from the import list or covered
by simply approving the entire readback group. The probe found no need
to type code or invoke a compiler outside Prism during this operation.
wasm-tools belongs to the independent probe only.

### Cutover decision for the combined signing reader

Keep d8319ec2 pending. The [six reports](reader-signing/),
[index](reader-signing-index.json) and [admission](reader-signing-admission.json)
apply to the 8,066,821-byte unbound image only. From #27 at 844ef56 run
`node tests/shared-browser-fixture.mjs --reader-signing` and copy
build/reader-signing.json into BRIDGE/build. BRIDGE is build/dispatch-model
from #8 at 56533ac. Run the archived replay here with
`node tests/issuer-declaration.mjs --reader-signing "$BRIDGE"`.

For a fresh replay, use Chromium 156.0.8078.79 and Node 24.22.3. Set GEN to
tests/self-generation-engines.mjs from #36 at ced7b69, SHA-256
`feba889df11049f78a3756af0fe0aa96675ea6e838c2c84aab1faf048ff7b844`.
Use absolute paths for BRIDGE and GEN. Set CHROMIUM to the browser executable.

```sh
(
  set -e
  cd "$BRIDGE"
  export NODE_OPTIONS=--max-old-space-size=2950
  image=build/reader-signing.json
  digest=d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0
  edge=0e277d9e9e62c785f3f595bd35a9658fa65b6cf00b8963dfc9105246cf9aa727
  set -- "--successor=$image" "--image-pin=$digest" "--edge-pin=$edge"
  node tests/compiler-service-browser.mjs --bindings "$@"
  node tests/compiler-service-browser.mjs --direct "$@"
  node tests/runtime-isolation.mjs "$@"
  node tests/runtime-lineage.mjs "$GEN" "$@"
  node tests/isolated-generations.mjs "$@"
  for report in bindings fields isolation
  do
    pin=$(sha256sum "build/review-$digest-$report.json" | cut -c1-64)
    set -- "$@" "--$report-pin=$pin"
  done
  node tests/integrated-runtime.mjs "$@" --reports=build
  set -- "--successor=$image" "--image-pin=$digest" "--edge-pin=$edge" --reports=build --index=build/signing-review-index.json
  node tests/index-successor.mjs "$@"
  node tests/runtime-admission.mjs "$@" --index-pin=592cc7aa1bb8bea7bd73649259f792218ac4fd5822fda9dcf56d6005323b1ee5
)
node tests/issuer-declaration.mjs --reader-signing "$BRIDGE" "$BRIDGE/build"
```

The archived and fresh results agree. Chromium submitted 158 bindings
covering 1,011 options and 42 direct edits. Both engines rebuilt 42 outputs
and nine targets and agreed on d8319ec2 → f6e440a8 → 18f4d953. Isolated
generation refused source reads and subprocess execution with zero fetches.
Removing a control or weakening process isolation fails even after updating
the affected report digest. The Studio form through confirmed 27-part
encrypted draft in [#8 at 4aa10bf](https://github.com/afflom/prism-console/blob/4aa10bf/docs/evidence/studio-handoff.md)
also succeeded. These checks revealed no required workstation build step.

There are 832 modeled kernel functions and no inherited handlers. The
development verifier accounts for 753 generic callbacks and still has
258 callbacks in 15 application groups. This measures outstanding local
review. Neither publisher predicate specifies a callback quota. In
particular the browser version policy above needs separate accounting.
The verifier refuses either unilateral positive declaration.

The [declaration](reader-signing/runtime-capabilities.json) is 4,205 bytes,
SHA-256 a6ba195aa2850eeb71aefb48fb12582520097d7dba3aad0e6f6843ca5a781672.
hostToolchainRequired is false. Rank 30 requires inPrismRuntimeComplete,
and rank 32 requires both that and graphicalAuthoringOnly. Both declarations
remain false. Native and portable runtime.accepted failed. The two results
and both negative controls match the [prior publisher evaluation](https://github.com/afflom/prism-console/blob/56533ac/docs/evidence/runtime-publisher.json)
on the identical declaration and rule revision. No new publisher approval,
successor binding, signature or final distribution is implied.

### Version routing for the first artifact upgrade

The later graph arithmetic above cannot choose the first artifact target.
In the exact d8319ec2 reader, `tests/reader-boundary.mjs` places a throwing
probe at graphTarget in a test-only copy. Both SCM and MCP graph controls
reach it. Both kernel routes reject a 1.51.0 parent in this 1.52.0 reader,
require an explicit target on a 1.52.0 parent and reach the missing
operations check with 1.53.0 supplied. None calls the graph fallback.

The first upgrade starts on the installed 1.51.0 reader. The [#38 live
head comparison](https://github.com/afflom/prism-console/blob/c06336d5/docs/evidence/stable-release.md#live-unsigned-head-for-the-combined-reader-and-signing-image)
checked preparation with an explicit 1.52.0 target. The artificial overflow
case is a separate later-graph concern. This finding neither changes the
runtime declarations nor supplies publisher evidence or approval.

## Enrollment installation review for 3eb80adf

The [unbound input](enrollment-review.json) is the enrollment image from
#8 at d7462db, SHA-256 `3eb80adff31555b29a5df2cbc29ee27355c1891fbd7d9abbf301c17a65ac7de1`.
Repeat the combined browser measurement commands with
`PRISM_MEASURE_IMAGE=enrollment` and build/enrollment.json. Use
`node tests/reader-boundary.mjs --enrollment` and
`node tests/enrollment-boundary.mjs --enrollment` for the import and
stale action controls. The #27 isolated installation and the later
combined enrollment worker have different hashes and need separate evidence.

| Measured document | SHA-256 | Escaped bytes |
| --- | --- | ---: |
| [Standards witness](enrollment/standards-conformance-witness.json) | `99e892c5a10c5f67df0cb6e42e4fd20e3041b9aea59d948815ce3cb855861e91` | 20,943 |
| [Capability transcript](enrollment/capability-conformance-transcript.json) | `1d6b89ac0a0c95d733575f03e5713307f4951fdb8fd3446deb5eb29308519072` | 8,592 |

[Measured refusal](enrollment-measurement.json) on both engines covered
36 positive and 79 negative standards cases. Of 11 checks for 35
capabilities, only `runtime.accepted` failed. All 21 transcript mutations
failed. The isolated staging test recorded 173 signatures, 172 writes,
one refusal and 16 rejected changes across 40 assets.

Replacing 414 bytes of placeholders in the 8,149,568-byte input yields
8,178,689 bytes with 209,918 remaining. Both documents cleared rank 28.
Ranks 30 and 32 refused the incomplete runtime and graphical authoring
declarations. All twelve signed negative cases failed admission.

On the unchanged input, the archived 1.51.0 receiver in #38 at 132f0f2
accepted 388 of 391 posts. The accepted rows hash to
`59fb485dd0c9bf5fd19418aed448fed77af1447bedf940979f9ff0cdebff694d`.
Runtime capabilities and the two pending documents failed at 100, 174
and 175. There was no inventory, queue change or live submission.

## Shared enrollment worker

The [input](shared-enrollment-review.json) from #8 at fca6a06 hashes to
`5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2`.
Repeat the combined browser measurement with
`PRISM_MEASURE_IMAGE=shared-enrollment` and build/shared-enrollment.json.
Run `node tests/reader-boundary.mjs --shared-enrollment` and
`node tests/enrollment-boundary.mjs --shared-enrollment` for the browser
guards and stale-action checks. The graph version arithmetic difference
is still present on this input. The #27 disposable installation is separate.

| Measured document | SHA-256 | Escaped bytes |
| --- | --- | ---: |
| [Standards witness](shared-enrollment/standards-conformance-witness.json) | `7e11fe3eb9828e5350b847ab1838b94a8202e9a78f3fd64d6da865e26fa94a68` | 20,943 |
| [Capability transcript](shared-enrollment/capability-conformance-transcript.json) | `c1e83ab195705e0904fff9c176347c6e65a8ae95f8275952d5c5c575e6e24276` | 8,592 |

The [measurement](shared-enrollment-measurement.json) covers 36 positive
and 79 negative standards cases. On both engines, only `runtime.accepted`
failed among 11 checks for 35 capabilities. All 21 transcript mutations
were refused. The isolated staging test recorded 173 signatures, 172
writes, one refusal and 16 rejected changes across 40 assets.

Replacing 414 bytes of placeholders in the 8,166,693-byte input gives
8,195,814 bytes with 192,793 remaining. The documents cleared rank 28.
Ranks 30 and 32 refused the incomplete runtime and graphical authoring
declarations. All twelve signed negative cases failed admission.

The unchanged input passed 388 of 391 posts at the archived 1.51.0
receiver in #38 at 132f0f2. The accepted rows hash to
`c662e627b1c33f99c63eeeea1a6510836f4e00f0dee9d8708d5487e722abf48b`.
Positions 100, 174 and 175 failed on runtime capabilities, standards
witness and capability transcript. No inventory, queue change or live
submission resulted.

## Receiver check with the measured documents

A second isolated run replaced only the two pending bodies in 5c182ab6
with the [standards witness](shared-enrollment/standards-conformance-witness.json)
and [capability transcript](shared-enrollment/capability-conformance-transcript.json)
above. The comparison checked the original review subject, both document
digests and the complete resulting bytes against the measurement. The
8,195,814-byte copy had SHA-256
`435083fc461ff70f08fbae2e5c2bd7e59784c86f2456573a02d33e9705674e8b`.

| Receiver input | Verified | Bundle parts | Missing record positions |
| --- | ---: | ---: | --- |
| Original shared image | 388 of 391 | 215 | 100, 174, 175 |
| Shared image with measured documents | 391 of 392 | 216 | 100 |

The only missing path was `/artifacts/runtime-capabilities.json`.
The archived publisher rejected it with `HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN`.
The 391 accepted rows had SHA-256
`17839d5b8b3b5a1a73b532a279a24469b701dc0d4db9a5bb94a5f1beb9f3b403`.
No inventory was issued. The queue was unchanged.

A receiver receipt confirms storage. The transcript itself reports
`runtime.accepted` failed and `allChecksPassed` false. The measured
copy therefore remains ineligible for submission. After the runtime
changes, regenerate both documents against the new subject.

Run from this branch's build/dispatch-model. BRIDGE and STABLE are the
absolute dispatch-model directories at ff61172c (main) and c06336d5
(#38). IMAGE is the exact shared-enrollment.json from #8. The test uses
a disposable signer and in-memory ledger. It checks that the underlying
readback exits with an incomplete inventory and deletes its temporary files.

```sh
node tests/shared-receiver-refusal.mjs "$BRIDGE" "$STABLE" "$IMAGE"
```

## Proposal and editor boundary checks

Repeat these checks on the unbound #8 models from the dispatch-model
directory, with wasm-tools on PATH.

```sh
for image in proposal-decisions proposal-editor; do
  node tests/reader-boundary.mjs "--$image"
  node tests/enrollment-boundary.mjs "--$image"
done
```

| Input | SHA-256 |
| --- | --- |
| proposal-decisions | `1d51b81abee018b73ca523c9349da9f8d6bd33e0348a0714bba1092e85d16a73` |
| proposal-editor | `307a71f295261fa8313e343c18b73d9b1b27f254f4d1155d6f7e27ebc728be73` |

Both engines matched three ordinary graph successors. The browser
refused an old parent and a malformed version. Both kernel routes
required explicit targets. The synthetic minor overflow still gives
`1.-2147483648.0` in the kernel and `1.2147483648.0` in the browser.
The new model preserves the existing browser decision.

On both images a changed batch, summary, recovery, source or checkpoint
required renewed review. Each run refused a stale form and an altered
plan before one simulated send. No signatures or uploads were made.
The original reader, enrollment and shared enrollment inputs also
passed. Both commands rejected an unknown fixture and extra arguments.
This checks the release controls only. Both evidence assets remain
pending in these inputs.

### Self-test control before declaration

Run `node tests/reader-boundary.mjs --self-test` and
`node tests/enrollment-boundary.mjs --self-test` on #8's 9962ec63
input, SHA-256 `9962ec634cb747c63e9e30b658c590a4847de560fab97357cca82ce80109898f`.
The reader checked 31 imports and six refusals. Both engines matched
the three ordinary successors, two browser guards and the same synthetic
overflow difference. Both routes required explicit kernel targets.

Blank, malformed and empty operations failed. A changed batch, summary,
recovery, source or checkpoint required fresh review. A stale form and an
altered plan failed before one simulated send. Both commands refused
an unknown fixture and extra arguments. This input has both runtime flags
false and both evidence assets pending. It cannot establish final admission.

### Declared runtime on the unsigned candidate

Use the [unsigned build from #8](https://github.com/afflom/prism-console/blob/35a67229/docs/evidence/runtime-admission.md)
with SHA-256 `b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909`.
Copy it to build/declared-runtime.json and repeat the
[combined browser commands](#combined-browser-after-the-kernel-size-change)
with `PRISM_MEASURE_IMAGE=declared-runtime`. For the receiver, set BRIDGE
and STABLE to build/dispatch-model in checkouts of ff61172c and c06336d5
respectively. Run from this PR's build/dispatch-model.

```sh
node tests/reader-boundary.mjs --declared-runtime
node tests/enrollment-boundary.mjs --declared-runtime
node tests/shared-receiver-refusal.mjs "$BRIDGE" "$STABLE" build/declared-runtime.json
```

With both bodies pending, the [input](declared-runtime-review.json) failed
rank 28 among the targeted expressions and reported two rank 25 standards
contradictions. No catalog entries verified. Both engines passed all 11 capability checks for 35 advertised
capabilities. The staging fixture verified all 174 writes across 40 assets
and rejected 16 mutations. The browser and kernel still differ on synthetic
minor overflow as described above.

| Serialized item | Bytes |
| --- | ---: |
| Original | 8,222,949 |
| Pending bodies removed | 414 |
| Escaped [standards witness](declared-runtime/standards-conformance-witness.json) | 20,943 |
| Escaped [capability transcript](declared-runtime/capability-conformance-transcript.json) | 8,526 |
| [Measured copy](declared-runtime-measurement.json) | 8,252,004 |
| Remaining under 8,388,607 | 136,603 |

Only those two bodyText values changed. The measurement records both document
digests and the original and resulting subject digests. The distribution now
hashes to `497f1c9781a7f66a7b566245407a5fc517b415abafa6fa5fd2dfe070720a20fb`.
Both engines verified all 36 standards catalog entries without contradictions.
The archived
1.51.0 receiver verified 395 of 395 posts including 218 bundle parts. The
ordered inventory SHA-256 was
`26d2c241ae3fdb7f9d5a3395d39043d49b41e9bf6b5a590930dc7e93ffe36917`.
The queue was unchanged and nothing was submitted.

All 14 disposable signed submissions with successful telemetry were refused.
For each document we tested deletion, empty content, pending status, failure,
a stale kernel and a contradiction. A failed capability check was also refused.
The intact pair stopped at missing independent journey reviews. Publisher
recognition, approved evidence and signed final submission remain outstanding.

#### Checks on 497f1c97

The 42-row rule table has SHA-256
`d706f2377d44e39201bf1849602fb7788ade04a824b8f5a5613da9d505d6616a`.
The native and portable handlers agreed on all three checks below.

* `eval_rule` accepted all 13 rows with a target path and expression.
  Ranks 27–29 checked the OAuth protocol, capability transcript and admission
  observer. Rank 31 checked media projections. Ranks 33–34 checked emission
  policy and flow control. Ranks 30, 32 and 38–42 checked runtime capabilities.
* `prism_verify_standards` checked the witness against the catalog for rank 25.
  Changing only catalogKappa on the witness produced
  `UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN` on both engines.
* `prism_verify_testnet` caught all 52 planted defects. The separate
  dynamic-rule inventory entry reports zero tests. This local battery
  does not provide a named hosted Testnet verdict.

Ranks 1–26 have no standalone target expressions. Ranks 35–37 have no
target path. Their portable checkpoint, staging seal and semantic graph
predicates require additional context. We do not derive individual approvals
for those rows from the catalog count or the archived staging readback.

The measurement test calls `verifyReleaseSignature` on a DSSE statement for
the intact pair and verifies the signing key fingerprint. The disposable
directory rejects missing, duplicate, revoked, contributor and wrong-issuer
entries. A corrupted signature and a trailing byte on the distribution also
fail. This tests reviewer recognition independently of submission. The
fixture has no authority over the live publisher or SCM.

Run `node tests/release-evidence-handoff.mjs --declared-runtime` with
the fresh reports above. The read-only inspection separates the input's
standards contradictions and targeted ranks from the projected documents.
The raw input still reports zero verified catalog entries and two
contradictions, even with valid replacement documents available. The
inspector produces neither a signing request nor a release.

The measurement test also changes the transcript kernel digest and the
negative test count separately. On these two mutations the standards
handler still returned success and none of the 13 expressions refused.
Both failed the anchored byte comparison and signed submission checks.
The [archived receiver replay](https://github.com/afflom/prism-console/pull/34#issuecomment-8015786482)
also rejected the changed transcripts. A standards verdict alone cannot
establish release eligibility.

## SDK successor on the declared runtime

The handoff browser produced 98ab664e from the b65ab7b1 input projected
to 23d751bf. The [measurement](declared-successor-measurement.json)
binds its own [witness](declared-successor/standards-conformance-witness.json)
and [transcript](declared-successor/capability-conformance-transcript.json).
These two documents are for the SDK successor only. They do not apply to
the 497f1c97 release candidate.

Run from the evidence branch's build/dispatch-model with the same locked
dependencies, tools and prior capability-transcript-report.json as the
declared runtime check above. Set BROWSER to the absolute dispatch-model
directory on the browser branch at 6f9181bf with build/unsigned.json and
build/publisher-unsigned-review.json. Set STABLE to the corresponding
release directory at 3083d01e. The two commands below reconstruct the
unmodified successor and a separate copy using the recorded pair.

```sh
node tests/sdk-measurement-input.mjs "$BROWSER"
node tests/sdk-measurement-pair.mjs
sha256sum build/declared-successor.json build/measured-successor.json
```

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| declared-successor.json | 8,231,128 | 98ab664e70cdbe2644fef25b11aa4253685149b1711d2c3987eb11434a84c7e1 |
| measured-successor.json | 8,260,174 | 5b1bcc27350618a19c14a0ae49439598f4f4b9989a8742de3be801a0679f2a70 |

To measure again, use Node 22.23.2 and Chromium 141.0.7390.37.
Keep the raw probe reports private.

```sh
export PRISM_MEASURE_IMAGE=declared-successor
node tests/capability-transcript-review.mjs "$PRISM_MEASURE_IMAGE"
node tests/release-image-review.mjs "$PRISM_MEASURE_IMAGE"
node tests/factor-probes.mjs --measurement transactions issuer navigation onboarding factor-observe
node tests/staging-integrity.mjs --measurement
node tests/measurement-witness.mjs
```

The tests used disposable identities. The issuer, OAuth resource and signed
peer comparison ran on the modeled review.test origin. The browser refused
passkey registration there. A separate isolated browser check used the fixed
prism.uor.foundation relying party and verified the device binding after
reload. These observations do not establish a single hosted onboarding
session. The transaction fixture accepted 174 parts for the 40 files
outside the two evidence documents. Both engines passed the 36 standards
profiles and all 11 capability checks. Fourteen signed submission cases
were refused, including the intact pair without independent journey reviews.

Run the archived receiver with the paired copy.

```sh
node --max-old-space-size=2700 "$STABLE/tests/parent-readback.mjs" "$PWD" \
  --selected "$PWD/build/measured-successor.json" \
  5b1bcc27350618a19c14a0ae49439598f4f4b9989a8742de3be801a0679f2a70 --require-complete
```

The archived 1.51.0 receiver verified all 395 individual records including
218 bundle parts. No rows were missing. The full inventory SHA-256 was
`c543820eb970f6fb53eae7a39d7c6ddc1d7a1945ed170a1b1cdbc08b85cb8afe`.
The queue stayed unchanged. This does not show that an inline proposal
fits the receiver, supply the detached receipts or authorize a browser
submission. Independent journey evidence and publisher approval remain open.

### Staging on 1.52.0 and the browser version check

After generating measured-successor.json above, use the browser branch at
da6b9ed9 and the release branch at 3083d01e. The test provisions and
retires a disposable installation with a private SQLite ledger.

```sh
node --max-old-space-size=2520 tests/sdk-installed-stage.mjs "$BROWSER" "$STABLE"
```

The installed 23d751bf compiler reproduced the 98ab664e handoff. Its
parent matched the workspace revision daafc388, but the browser requires
the target version to be newer. The emitted comparator returned zero
for target 1.52.0 against workspace 1.52.0. Even with a separate approved
review, this handoff would fail before the browser started staging.

A separate direct exercise of the installation's staging API used disposable
signatures over the measured 5b1bcc27 file. The installed encoder matched
every independently reconstructed part. After restarts at the first part
and the head, the verifier read back and authenticated 395 records including
218 kernel parts. The 7.9.0 inventory SHA-256 was
`72bdd0779deaa346243372b5cc546e24406dc0d18186e882e5780f51750a2ec0`.
A missing head and a duplicated part were refused. The queue did not change.
These local writes cannot count as browser submission, independent review
or 7.8.0 publisher receipts.

### Exact candidate storage and issuer origin

Run `node tests/candidate-install.mjs` from build/dispatch-model after
generating declared-runtime.json and declared-runtime-measured.json.
Node 22.23.2 and 24.22.3 produced the same results.

| Exact input | SQLite writes | Verified after reopen | Second ledger | Discovery at review.test | In-process issuer control |
| --- | ---: | ---: | ---: | ---: | ---: |
| b65ab7b1 | 1 | 1 | 0 | 503 | 200 |
| 497f1c97 | 1 | 1 | 0 | 503 | 200 |

The existing materialized installer fails to import workspaceLedger from
both translators. For each image an independent offline worker loaded
all 42 assets and compiled its original Wasm. The worker mapped the
translator's ledger requests to a private SQLite database and denied
all other outbound fetches. An ephemeral maintainer staged the signed
genesis header through the candidate's MCP and GraphQL interfaces.
After reopening SQLite and reinstantiating the kernel, the stored DSSE
signature, payload and path verified. A separate database returned no entry.

With the same disposable issuer keys, clients, publisher and transaction
storage, the identity handler refused discovery at the private origin.
Changing only the incoming request URL in process to the declared issuer
returned 200. Both the issuer and the interop audience are bound to
https://prism.uor.foundation. No requests went to that site. The worker
does not issue an installation receipt, expose a sign-in route or change
the reviewed bytes. A private publisher still needs a supported issuer
origin and audience binding for these exact images.

### Common image for publisher identity and signed peer projections

Start with declared-runtime.json at b65ab7b1. Use Node 22.23.2 and
Chromium 156.0.8078.79 from build/dispatch-model.

```sh
node --max-old-space-size=3800 bootstrap/common-host.mjs
node --max-old-space-size=4050 tests/common-rebuild.mjs
CHROMIUM=/usr/bin/chromium node tests/common-slot.mjs
```

The resulting build/common-host.json has 8,234,737 bytes and SHA-256
`f8d4d399fcce4eac50bd287684a39cf401312b4326b91472d85e2d0cc7ad97f6`.
Both native and portable cold builds reproduced all bytes. The new
kernel SHA-256 is 2624eaec7c546eae7813cd02ad197c3aef32e4c6b4336a9287ba7cbb2a19c0ec.
The claims rule reads discovery from the publisher directory argument.
The host supplies that field separately from the signed grant. Stable
keeps the model default. The stable issuer suite on these bytes passed
both algorithms and 25 negative cases with local Chromium.

The publisher entry in publisher/common-slot.mjs checks the image and
origin model against external review pins, verifies the bound key pairs
and opens a private database for each installation. The emitted host
binds discovery and the identity peer audience together. Each instance
owns its cache. The two browser sessions shared issuer keys and clients
on bridge.test and second.test. Both accepted their own codes and access
tokens, refused cross-origin codes and tokens, and refused code reuse.
Each enrolled a disposable account and verified four signed projections.
A signed statement for the wrong origin failed. An unreviewed origin,
an incorrect model pin and requests for stable on a private slot failed.

This local run covers the OpenID identity issuer, peer audience and
private ledger. It supplies no live installation receipt or provider
sign-in. The separate MCP authorization server metadata in the bundle
still describes stable. The publisher evidence verifier requires a
matching installation binding before it can accept a new origin. Do
not carry forward review signatures or evidence from another digest.

### Identity bindings at stable cutover

After building common-host.json, run `node tests/cutover-identity.mjs`
from build/dispatch-model. The offline test selects the pinned common
image and the reconstructed 1.51.0 archive. It uses the fixture ledger,
disposable issuer keys, SQLite grants and signed enrollment. The selected
host advertised both issuer keys alongside the four namespace keys and
verified four signed identity projections. Both warm and fresh workers
advertised only the replacement issuer keys after rotation. Two changes
during dispatch returned 503 without publishing a successful audit row.
The archived route served its own keys after removal of the binding.

In the publisher's atomic snapshot, set the optional top-level
`identity` to a frozen object containing `installation` (the selected
image SHA-256), `origin`, `issuerBinding` (the private PRISM_OPENID
value) and `identityPeer` (PRISM_IDENTITY_PEER). Keep the same reference
across reads until rotation. Replace the object atomically with its
dependencies. Remove it in the same snapshot that restores the archive.
Never serialize these values into a queue, receipt or public policy.
The serving verifier still chooses the bytes. This dispatch test supplies
its own selection and cannot demonstrate signed activation.

On the private test slot, both sessions now share the same disposable
holder key in addition to the same issuer keys. Cross-installation
refusals still passed. Until the private MCP authorization server is
bound, the slot refuses the stable OAuth metadata and bearer requests
outside the identity routes with an uncacheable 503.

### Common image measurement before the replay policy change

Use Node 22.23.2 and Chromium 156.0.8078.79. After rebuilding
common-host.json, run

```sh
export PRISM_MEASURE_IMAGE=common-host
node tests/capability-transcript-review.mjs common-host
node tests/release-image-review.mjs common-host
node tests/factor-probes.mjs --measurement transactions issuer navigation onboarding factor-observe
node tests/staging-integrity.mjs --measurement
node tests/measurement-witness.mjs
```

The [measurement](common-host-measurement.json) and
[subject](common-host-review.json) cover f8d4d399 only. Both engines
passed 11 capability checks and 36 standards checks. The fixture ledger
accepted 174 signed parts. The two [evidence documents](common-host/)
increased the distribution from 8,234,737 to 8,263,792 bytes, leaving
124,815 bytes. All 14 signed negative cases were refused, including the
intact pair without independent journeys. This image predates the
checkpoint replay correction on #27. None of these results authorize
its successor.

### Independent Testnet staging review for isolated J-29

To exercise browser `attachSuccessor` and `POST /reviewed-successor`
through the real authenticated `mountTestnet` gateway without weakening
stable review (`verifiedRelease`, `requireJourneys`, and
`verifySubmission` remain unchanged), use
`verifier/testnet-staging-review.mjs` and the opt-in `stagingSuccessor`
option on `publisher/gateway.mjs` (mutually exclusive with `successor`,
not carried across `reopen`).

The staging statement uses its own predicate type
`https://uor.foundation/predicates/prism-testnet-staging-review/v1` with
`scope: "isolated-testnet-staging"`, `eligibleForStable: false`,
`releaseReady: false`, `changeStable: false`, and `stagingBinding.journeys: null`.
It binds the exact isolated installation pins (`origin`, `imageSha256`,
`ledgerSha256`, `slotSha256`, `requestSha256`, `packageManifestSha256`),
publisher directory, active maintainer reviewer, review subject,
successor bytes, all five observation files, and both evidence documents.
It refuses stable verification (`verifyReleaseSignature`,
`verifySubmission`), SCM candidate/approval/promotion statements,
cross-installation or directory replay, and tampered evidence or
signatures.

Run from `build/dispatch-model` with `CHROMIUM` set and the cached
`declared-runtime.json`, `declared-runtime-probes/`,
`declared-runtime-capability-transcript-report.json`, and
`publisher-unsigned-review.json` inputs:

```sh
node tests/testnet-staging-review.mjs
```

This verifies isolated staging transport only. It cannot authorize
stable promotion, replace full journey review, or stand in for live
provider sign-in.

### Signed checkpoint replay and four-edit successor

Use the two builds from [#27 at 38ac4ca9](https://github.com/afflom/prism-console/blob/38ac4ca9/docs/evidence/browser-journeys.md#revision-replay-on-the-common-publisher-image).
Copy build/common-replay.json and build/replay-successor.json into this
branch's build/dispatch-model/build directory. From build/dispatch-model
use Node 22.23.2 and Chromium 156.0.8078.79.

```sh
node tests/common-slot.mjs --replay
node tests/cutover-identity.mjs --replay
for image in common-replay replay-successor
do
  export PRISM_MEASURE_IMAGE="$image"
  node tests/capability-transcript-review.mjs "$image" &&
  node tests/release-image-review.mjs "$image" &&
  node tests/factor-probes.mjs --measurement transactions issuer navigation onboarding factor-observe &&
  node tests/staging-integrity.mjs --measurement &&
  node tests/measurement-witness.mjs &&
  node tests/sdk-measurement-pair.mjs "$image" || exit 1
done
```

| Input and report | With the two measured documents (SHA-256) | Bytes | Free |
| --- | --- | ---: | ---: |
| [d5bd7593](common-replay-measurement.json) | 269039eee0465f186fd760a1c17941febc425f64adc28a93b478ba329695b449 | 8,264,972 | 123,635 |
| [f43589e5](replay-successor-measurement.json) | f66efd3460b50cdd071d79dcfa97f5fc79a26ab1f4204a41a342dc2e3c0479a2 | 8,267,544 | 121,063 |

Both passed 36 standards and 11 capability checks on both engines,
caught 52 planted defects and refused 14 signed cases per input.
The pair check reads the exact stored bodies and verifies their subject
and the complete distribution. The staging reviewer independently
produced the same f66efd34 bytes from raw local observations. Neither
distribution has a stable signature or a complete journey review.
The two private issuers, wrong-audience refusals, rotation and archive
fallback were tested on the installed d5bd7593 image.

### Private provider handoff on the shared image

On the combined #27 and #34 tree, before scheduling J-32, check the selected private origin without a real
account. From build/dispatch-model, use the independently reviewed bundle,
its SHA-256 and the private ledger digest from the installation review.

```sh
node tests/provider-link-hosted.mjs --preflight --image "$BUNDLE" \
  --origin "$ORIGIN" --candidate "$IMAGE_SHA256" --ledger "$LEDGER_SHA256"
```

The runner checks the served page bytes, the installation header, a
workspace read and rejection of an invalid bearer. It refuses an
unconfigured authorization slot. The isolated worker test
`node tests/provider-target-review.mjs` passed on ed65d835 with 12
negative controls. The two-origin identity and rotation tests also passed
using `node tests/common-slot.mjs --signal` and
`node tests/cutover-identity.mjs --signal`.

Once the publisher and account holder are ready, pass the same
`--image "$BUNDLE"` to both the existing J-32 prepare and hosted commands.
The private state records its digest. The hosted run repeats the preflight
before enrollment and checks both headers throughout. The holder must keep
state and both distinct Google proofs private. Only the reviewed redacted
report belongs in evidence. The preflight does not establish a live login,
unlink, fresh login refusal or ChatGPT reconnection.

### Reviewed release signal and four-edit successor

Use the two SDK outputs from #27 at 86af911b. Repeat the capability,
image, factor, staging integrity, witness and submission measurements
with PRISM_MEASURE_IMAGE and PRISM_REVIEW_IMAGE set to the row name.
From build/dispatch-model, run `node tests/sdk-measurement-pair.mjs NAME`
for each row to reproduce the exact attachment from the stored documents.

| Name | SDK SHA-256 | Measured SHA-256 | Bytes | Remaining |
| --- | --- | --- | ---: | ---: |
| common-signal | ed65d835c5444ce2c6c062d227f0660dd588b8718963f9818d02f1cf68037501 | 66784b21f0336dc37e9abe2e8d93a6cb406c8bb961bd5050a2bfc8694a5f4434 | 8273723 | 114884 |
| signal-successor | 80a3fba7351298a8776130345d8ae9c9a9fa6cd0dc178cf41dc8bca1517d3c5f | 7408e9235404e4766541108a245f014abe6ad74b4e1ca2c41730f1db45841dae | 8276295 | 112312 |

Each input passed 36 standards and 11 capability checks on both engines.
The admission review rejected the altered rank 25 catalog, unbound
transcripts and 14 signed contradictions per image. Only the two reviewed
document bodies changed. The independent Testnet staging reviewer in #27
computed the identical 7408e923 distribution from the successor probes.
This is a disposable staging review. Both reports keep releaseReady false
pending complete journey evidence and publisher authorization.

### Per-installation private MCP OAuth binding (`common-mcp.json`)

Built as a separate named successor from `common-signal.json`
(`ed65d835c5444ce2c6c062d227f0660dd588b8718963f9818d02f1cf68037501`)
without altering existing pins (`ed65d835` / `80a3fba7` / `66784b21` /
`7408e923`), `common-host.mjs`, `src/installation-origin.js`, or stable
defaults (`installation === null`).

| Artifact | SHA-256 | Bytes | Kernel SHA-256 | Source BLAKE3 |
| --- | --- | ---: | --- | --- |
| `common-mcp.json` | `897b1e4c177601c81b9d38c9b7f1f49302139c01afbc117a44263599e259e15f` | 8,255,870 | `2872e1b762ebc2e3424309e581bfd1a3f4756ce5fc5bfcd7e77c31039e69bf54` | `blake3:e4004ac73053223fae66d798f820cf7e1af46335a79f27b3e0f9308bb8ae85e2` |

`src/installation-mcp.js` and `bootstrap/common-mcp.mjs` bind
`installationOrigin`, `installationClient`, and `requireAudience` solely
from the trusted `installation` binding in `publisherHost(installation)`
(never from request headers, query parameters, or bodies). When
`publisher/common-slot.mjs` receives an explicit reviewed
`authorization` binding (`origin`, `resource`, `clientId`, `redirectUri`,
Ed25519 public `key` with `kid` and no `d`), it exposes only the
allowlisted MCP OAuth routes and serves slot-bound discovery metadata,
JWKS, and `WWW-Authenticate` headers. Without `authorization`, private
slots remain fail-closed (`503`, `cache-control: no-store`).

**Direct-credential `aud` contract on bound private MCP slots:**
`Authorization: Bearer uor1.` tokens (both PKCE and direct) MUST carry
`aud` equal to `<origin>/mcp` or `<origin>` (ignoring trailing slashes).
Unaudienced, foreign-origin, and stable (`https://prism.uor.foundation`)
credentials are refused with `401` and the slot's
`WWW-Authenticate` metadata URI.

```sh
node bootstrap/common-mcp.mjs
node tests/common-mcp-slot.mjs
```

No live provider sign-in, hosted deployment, or stable promotion is
claimed by these disposable controls.

### Signed parent and private discovery on one image

On a combined checkout with #27 at 2f382349 or later, start from
common-signal.json and run the following from build/dispatch-model.

```sh
node bootstrap/common-parent.mjs
node bootstrap/common-mcp.mjs --checkpoint
node tests/installation-discovery.mjs --checkpoint
```

The combined checkpoint-mcp.json SHA-256 is
d31e8ed86d439b8e29e2ce4fe11b0f8207dc9f78332444bc9f915210af57e2ba.
Both engines reproduced all 8257824 bytes. The default MCP build still
reproduces 897b1e4c. The isolated issuer-only regression is available
via `node bootstrap/split-issuer.mjs` and `node tests/installation-discovery.mjs`.
The original ed65d835 discovery route returned four stable keys alongside
the two identity keys. The private route now returns exactly the two
reviewed keys. Stable retains its existing response.

For a shared installation, call bindInstallationDiscovery with the raw
image, independently verified installation, reviewed origin model bytes,
public OAuth JWKS and the independently authenticated SHA-256 of the
canonical prism.publisher.discovery.v1 binding. The binding includes
origin, image, receipt, ledger, slot, model and OAuth key digests, and
request and package digests when present. Pass the returned installation
directly to the machine reviewer in the same process. A capture cannot
supply that trust decision. The verifier derives the served discovery
documents separately and still checks the raw installation bytes.

The in-process private worker passed nine requests across MJ-19, MJ-20
and MJ-48, including the compiler projection, actual discovery and
both key routes. Tests rejected missing or swapped installation headers,
foreign ledgers, the six-key legacy response and other key or model
substitutions. Two disposable origins refused each other's same-key
credentials. This covers a subset of machine observations. A real
installation receipt, full authenticated inventory and browser signers
are still required.

### Browser direct signers bound to installation audience (`common-mcp-browser.json`)

Built as a separate additive successor from `common-mcp.json`
(`897b1e4c177601c81b9d38c9b7f1f49302139c01afbc117a44263599e259e15f`,
kept reproducible) updating both browser direct `Bearer uor1.` signers
— `controller[4]` (`buildBearer()`) and
`runtime.accountControl.flows.signQuery` (with `case 'origin'` in
`controller[24]` and updated `compiler.controller` pin) — to include
`aud: location.origin + '/mcp'`.

| Artifact | SHA-256 | Bytes | Kernel SHA-256 | Source BLAKE3 |
| --- | --- | ---: | --- | --- |
| `common-mcp-browser.json` | `4030e4338042b4f491269e5609ce2d07e8652c9bf9672d4a0892c3f55c86d3ec` | 8,256,078 | `eeac36758ae2b15b1a855dc8b52c9e9b71f204fd640b8f2bcdd1bd0e0ebf28cc` | `blake3:452eec9dd130140e810d5347432486397e0f6bf923bbacce7c4c569ece6d695f` |

```sh
node bootstrap/common-mcp-browser.mjs
CHROMIUM="$CHROMIUM" node tests/common-mcp-browser.mjs
```

`tests/common-mcp-browser.mjs` launches real Chromium against two bound
`openCommonSlot` installations (`https://bridge.test` and
`https://second.test`) sharing the same enrolled Ed25519 account key,
verifies manager (`buildBearer`) and temporary-assistant (`signQuery`)
requests succeed (`200`) with `aud: <origin>/mcp` and slot headers,
refuses all replayed headers across installations (`401` with slot
`WWW-Authenticate`), and confirms the `897b1e4c` unaudienced manager
request is refused (`401`).

### Installation discovery during release review

The handoff reads the model and public OAuth key set from
`installation.config.modelBytes` and `installation.config.oauthKeys`.
For a shared image, the operator's verified package must carry both
`modelSha256` and `oauthJwksSha256` alongside the signed request,
package, slot and receipt identifiers. The reviewer reconstructs the
expected discovery commitment from those verified fields. It then checks
the supplied model bytes and public keys and passes the same installation
to the browser and machine reviews. The projection stays in process.
An older receipt without an OAuth key commitment cannot supply a new key
set through the configuration.

Run `node tests/discovery-handoff.mjs` from build/dispatch-model with the
checkpoint MCP bundle in build/, or give the bundle path and independent
SHA-256 as two arguments. On 24 December 2026 the projection check passed
on d31e8ed8 and 07fe94c2 and rejected 17 changes on each. The inputs
simulate the result of package verification. The test supplies no real
operator receipt, account action or release verdict.

### Common-slot installation request and package

The publisher signs the existing installation statement. Its request
digest now covers both the original model byte digest and the canonical
public OAuth JWKS digest for a shared slot. Supply the model bytes and
public JWKS as config.modelBytes and config.oauthKeys. The legacy
modeled request still uses the embedded origin and rejects an extra
key set. No private keys belong in the package.

Use commonSlotRequest to review the exact package request, then
packageCommon with the independently checked image, model and request
digests. The operator reviews the resulting manifest before activating a
private selection. The gateway verifies the six-file package and binds
the operator's storage, issuer keys and directory to that selection.
The verification result passes directly to discoveryForHandoff.

With the 07fe94c2 browser build in build/bound-browser.json, run
`node tests/common-package.mjs`. The disposable operator test exercised
two gateway opens and refusal after selection withdrawal, compared
the archived recovery bytes, verified the signed handoff and read back
both discovery paths through the package. Nine MJ-19/20/48 calls passed.
The test refused fourteen changes to pins, receipt, recovery, operator,
model, keys or package contents. It does not supply a publisher receipt.

### Combined checkpoint, split-issuer, MCP OAuth, and browser signers (`checkpoint-mcp-browser.json`)

Combines `#27` `f9b8b4c` (`common-parent.mjs` → `daad11dd…`),
`#34` `21d833a` (`common-mcp.mjs --checkpoint` → `d31e8ed8…`,
private-only 2-key issuer isolation + per-installation MCP OAuth), and
both browser direct `Bearer uor1.` signers (`common-mcp-browser.mjs
--checkpoint`, keeping `897b1e4c`, `4030e433`, and `d31e8ed8`
reproducible):

| Artifact | SHA-256 | Bytes | Kernel SHA-256 | Source BLAKE3 |
| --- | --- | ---: | --- | --- |
| `checkpoint-mcp-browser.json` | `07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416` | 8,258,032 | `ed22733340d0fe48a720c1e84d2f10a39e1a98f280d9bd8213775d7c199d0d93` | `blake3:d06d9274674788c95d1bedff73f5e7828fa4ca30cb21a0edcfccda53a6072fea` |

```sh
node bootstrap/common-parent.mjs          # on #27 f9b8b4c -> daad11dd...
node bootstrap/common-mcp.mjs --checkpoint # -> d31e8ed8...
node bootstrap/common-mcp-browser.mjs --checkpoint # -> 07fe94c2...
CHROMIUM="$CHROMIUM" node tests/common-mcp-browser.mjs --checkpoint
```

Verified Native & Portable deterministic self-rebuild on `07fe94c2…`,
real Chromium manager (`buildBearer`) and temporary-assistant
(`signQuery` + revoke) requests with `aud: <origin>/mcp` on both bound
slots, private-only split-key JWKS isolation (2 OpenID keys / 1 MCP
key), `providerTarget` preflight, all 4 cross-installation replays
refused (`401`), and `d31e8ed8` unaudienced Chromium manager request
refused (`401`).

### Checkpoint and audience-bound measurement

These are independent disposable measurements. The signed checkpoint
successor e74acbe8 reproduces the same attachment bytes as the browser
reviewer. The 07fe94c2 input is the checkpoint-mcp-browser output under
the local name bound-browser.json. Each measurement includes only the
two reviewed evidence documents. Neither authorizes a rollout.

| Input | Attached SHA-256 | Bytes |
| --- | --- | ---: |
| parent-successor | 017d1c0e3e4584d4c0eee65561670a1123a965a3abc1663774e3e101858cc80f | 8,278,141 |
| bound-browser | 0b2b8e72436a4f4c1f07f644f44e3e6252160603e0044c0d4d453fd8513d42a1 | 8,287,087 |

Run `node tests/sdk-measurement-pair.mjs parent-successor` and
`node tests/sdk-measurement-pair.mjs bound-browser` with their original
inputs in build. Both pairs passed the attachment comparison. In a
separate disposable publisher replay of the first pair, all 235 staged
records were signed across four groups. The runner verified the kernel
and 42 files through retirement and rollback. The bound-browser
measurement verified 36 standards and 14 signed refusal cases.

### Static file ledger identity

A signed package handshake followed by GET /mcp-manifest.json returned
the right image but omitted the ledger identity. The materialized adapter
now consults the same private ledger identity endpoint before both static
and dynamic responses. GET and HEAD carry the installation and ledger
hashes. The test `node tests/provider-target-review.mjs` checks both
methods and refuses a foreign identity or an unavailable ledger before
any file body is served. The J-32 preflight and twelve refusal controls
also passed. This changes newly built package manifests. Existing signed
package approvals cannot be reused for changed bytes.

### Signed gateway machine replay

```sh
node tests/common-package.mjs --machine --engine native --only MJ-01,MJ-19,MJ-20,MJ-48
node tests/common-package.mjs --machine
```

The targeted run observed all four journeys on the signed 07fe94c2
package. Its static manifest and console model came from the same
ledger-bound gateway as MCP. The default fixture path separately passed
MJ-01, MJ-19 and MJ-20. The full command reopens the package for each
session and uses the signed handoff and authenticated discovery model.
It reads both response identities from each transport call and checks
the actual private ledger entries for writes and leaks. Portable sessions
reopen with native compilation unavailable. Only a complete run invokes
reviewPublisherMachine. All signed captures stay in process and use
disposable credentials and an isolated database. A partial run provides
no evidence of full coverage or a hosted installation.

### Four edits on the audience-bound parent

The first observation timed out. Repeating factor-observe alone with
the original timeout and the same prerequisites completed successfully.
The successor 8664246e passed 36 standards, seven directory substitution
controls and 14 signed refusal controls. The browser staging reviewer and
`node tests/sdk-measurement-pair.mjs bound-successor` independently
produced e285aa5687e0e8bf2db20853b95a7e93b5561198812a3b32b408673f0024c75d.
The attached image is 8,289,659 bytes. Its releaseReady flag remains false.

### Four edits with compact staging

On the f2d080a8 browser, the four edits produced
b49e4ad42f19bc89592e61a5713138e23364fb35c174c02be70caad28fa61a03.
Both engines passed the capability checks. The 36 standards checks,
seven reviewer substitution controls and 14 signed refusal controls
passed. The independent staging attachment and
`node tests/sdk-measurement-pair.mjs compact-successor` reproduced
ce7fcacdb7e45a832418c19b08820582bdfae9b78de6a276bfdce91c2eca3469.
The measured successor occupies 8,293,683 bytes and is not release ready.
These observations cover the reviewed bytes only. Submission and a
cold queue read require a separate browser run.

The signed runner reads publisher-testnet.json from the verified package
and checks its hash before starting a session. Substituting the recovery
image failed before the first call. The following targeted check passed
on f2d080a8, including the static inventory and separate issuer keys.

```sh
node tests/common-package.mjs --bundle build/inventory-browser.json --machine --engine native --only MJ-01,MJ-19,MJ-20,MJ-48
```

### Independent assembly for `checkpoint-mcp-browser.json` (`07fe94c2` → `8664246e`)

The transition from `declared-runtime.json` (`b65ab7b1`) to
`checkpoint-mcp-browser.json` (`07fe94c2`) consists of six bootstrap
driver/context/rule steps touching 12 services, 7 `incoming` ports,
`edgeHost[0,2,3]`, `controller[4,14,24,26]`, `accountControl`,
`journeyReadback`, `edgeDispatch`, and `graph.authoring`, so it cannot
be expressed as workspace `operations`. Instead, the verifier audits
`07fe94c2` directly against `0305ecf7` `baseRules` (`4f32285a…`):

- `verifier/combined-image.mjs`: pins `checkpointMcpBrowserParent`
  (`07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416`),
  the 7 `mcpIncomingServices` (`oauth.client`, `oauth.exchange`,
  `oauth.resourceIndicator`, `rpc.authenticationRequired`,
  `ingress.client`, `ingress.authorize`, `ingress.bearer`), the 12
  changed `checkpointMcpBrowserRules` triples, and the 6
  post-restoration layout digests in `presencePorts`.
- `verifier/compact-image.mjs`: pins `checkpointMcpBrowserLayouts` and
  service order
  `8a71752200c0e49c1110cc641cfaea1c3135763d49c6291c8d26ff7c510e8732`,
  passing `studio` through to `reviewStudioScopes`.
- `verifier/studio-scopes.mjs`: checks the 161 studio scopes digest
  `1eca61a9897117903132592745e23e8be09e8988fc12284fab0d99799d5be272`
  for `07fe94c2`.
- `verifier/services.mjs`: passes `factor?.studioImage` to
  `presencePorts` and allows `incoming` in the `clock` context check
  for `oauth.exchange` and `ingress.bearer` on `07fe94c2`.
- `verifier/form-release.mjs`: recognizes `checkpointMcpBrowserParent`
  and pins `/manager-app.js`
  (`af37e22464c0f85b86b65064e5099d801bb6fb87e510464a170e5c5b2d838a9b`),
  `/artifacts/edge-translator-shim.js`
  (`b575722393c3f5b4a9badc5ce7ba1e4a702c18151bc876bf13d8d8fc538cb6ce`
  when unedited, and `function publisherHost(` when retitled), and the
  `/sw.js` `modelKappa` header.
- `verifier/edge-dispatch.mjs`: adds `replayReview`
  (`rules: af7da30b92caa4a4ec57a64d2cfee44c3237b114450d87f125124a2f9515674d`,
  `compiled: 2a162290644d3527bb5700a91850a1862e20b40854588e6d2c94af2785ff197e`).

Run `node tests/checkpoint-assembly.mjs` (from `build/dispatch-model/`
with `checkpoint-mcp-browser.json` and `checkpoint-mcp.json` in
`build/`). It verifies:

1. `reviewWorkspaceObservation(07fe94c2, [])` (0 edits, 832 functions,
   81 transitions).
2. `reviewWorkspaceObservation(07fe94c2, fourEdits -> 8664246e)` (834
   functions, matching
   `8664246ea7d4819ac6131a976b0310ba4f9a92b5924f8d0abd35636e119aec8a`).
3. `privateRevision(07fe94c2 -> 8664246e)` through the real
   authenticated `wasm-tools` private assembler (`releaseReady: false`).
4. Chained `saveCompilerLineage` + `privateRevision` from `07fe94c2` →
   `8664246e` → follow-up `setPublisherTitle` child (`ancestorOperations:
   4`, `operations: 1`, `releaseReady: false`).
5. Eight negative controls (missing private assembler, unrecognized
   `d31e8ed8` seed, truncated edit list, extra edit, tampered lineage
   edits, tampered base source, tampered `incoming` context, and
   tampered `/manager-app.js`).

#### Compact-inventory browser base (`inventory-browser.json`, `f2d080a8` → `b49e4ad4`)

`inventory-browser.json` (`f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90`)
is built directly from `07fe94c2` via `#27`'s `common-inventory.mjs`.
Relative to `07fe94c2`, all 161 `studio-scopes` entries
(`1eca61a9…`), `edgeDispatch`, `/artifacts/edge-translator-shim.js`
(`b5757223…`), the 7 `mcpIncomingServices`, and the 6 `presencePorts`
layout digests are unchanged; only `compiler.controller` (raw layout
`51f133630bd5f20c0c09df45411d8631e1a645ced1a3c5024d1bfdd68e252f89`,
restored
`fddd202e9a9f57054e115c2fb52d2824485d87dd4d85fcea03306596f48fa1f4`),
the service order digest
(`75892ed49d9e2fd50d8f05ef1685e96ccaa502cf147bd84244c74c15e5ae08ef`),
and `/manager-app.js`
(`99c89583742c8f4987d2a8f4c8dfe92c9899e7a00958a7fecd0a26630d7c8027`)
change.

Run `node tests/checkpoint-assembly.mjs --inventory` (with
`inventory-browser.json` and `checkpoint-mcp.json` in `build/`) to
verify `reviewWorkspaceObservation(f2d080a8, [])`,
`reviewWorkspaceObservation(f2d080a8, fourEdits -> b49e4ad4)`,
`privateRevision` via the real authenticated `wasm-tools` assembler,
chained `saveCompilerLineage` + `privateRevision` (`f2d080a8` →
`b49e4ad4` → `setPublisherTitle` child), and nine negative controls
(including mismatched `trustedRoot` cross-pinning against `07fe94c2`).
The default command without `--inventory` also runs the ninth negative
control cross-pinning against `f2d080a8`.

### Private revision log positions

MJ-09 on the disposable signed gateway writes two entries, then MJ-10
writes one. The next engine appends to the same ledger. The fixture
uses a different starting position and resets per session. The signed
capture retains each actual SQLite entry number and the verifier
requires increasing positions, matching write counts and exact agreement
with both MJ-09 save receipts. It checks each raw outcome digest before
comparing the engines by position within that save sequence. The summary
retains the absolute positions and the original hashes as well.
`node tests/machine-positions.mjs` rejected seven altered positions and
detected a changed seal across engines. The fixture retains its fixed
index check.

### Isolated preview on the common package

The common package uses the same governance preview guard as the
standalone package. It delegates only GET or HEAD with one exact
80-character lowercase hexadecimal candidate identifier to the installed
kernel. The private directory remains unavailable.

```sh
node --max-old-space-size=3400 tests/common-package.mjs --bundle build/inventory-browser.json --preview-root "$JOURNEYS"
```

Set JOURNEYS to the #27 dispatch-model directory. With Node 22.23.2
and Chromium 156 this passed on f2d080a8. The graph-only promotion
and fresh-session causal read used the private database. The six altered
reports were refused, the stale preview returned 404 and stable remained
on 1.51.0. Public readback runs separately from the worker, which still
forbids outbound network requests. The updated adapter changes the package
digest. Rebuild and verify a fresh package before relying on its identity.

### Inventory browser measurement

The f2d080a8 input has SHA-256
f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90.
Only the two measured document bodies are substituted.
`node tests/sdk-measurement-pair.mjs inventory-browser` reproduced
2a16d462dd7c1e0738f081516f68e9d0101f50c9d60407752078fa541e96526e
at 8,291,111 bytes. This leaves 97,496 bytes below the strict limit.
The capability check covered 35 advertised capabilities and refused
21 changes. An initial observation timed out. The isolated rerun passed
36 standards and all 14 signed refusal controls, with both engines
rejecting a broken rank 25 binding. The measured image remains
releaseReady=false pending the full release evidence and approvals.

### Common package GraphQL transport

The initial shared-action run on f2d080a8 reproduced the fixture's
two transport differences. Direct GraphQL returned 401 for two authenticated
account reads and 502 for three admission queries. The MCP results were
200. On the private authorization-bound package, POST /graphql now
translates a JSON GraphQL document into the installed execute_graphql
request and unwraps its result. Authorization, draft and capability
headers cross unchanged. Both transports use the same kernel handler.
The gateway checks framing only and supplies no operation-specific result.
This affects the signed package manifest, leaving the image unchanged.

```sh
node tests/common-package.mjs --bundle build/inventory-browser.json --machine --only MJ-01 --shared --sweep
```

Chromium and MCP agreed on all 36 comparisons (six actions, three
identities and two engines). Anonymous account reads returned 401 and
authorized reads returned 200. Eight malformed envelopes and two
unauthorized reads were refused. The standalone fixture and machine
verifier retain their prior expectations. A targeted comparison cannot
supply the complete signed journey replay.

### Reviewed `openCutover` GraphQL envelope parity

`publisher/cutover.mjs` now applies the same `graphPost` JSON-RPC
envelope translation as `publisher/common-slot.mjs` (`55502ed`) for
reviewed installations only (`policy.route.mode` equals `reviewed`) on `POST /graphql`,
preserving `401` `WWW-Authenticate` responses verbatim, `x-prism-installation`,
`cache-control: no-store`, and leaving the generated Testnet
package bytes and the `1.51.0` archive path untouched.

Run `node tests/cutover-graphql.mjs` (from `build/dispatch-model/` with
`build/measured-inventory-browser.json` `2a16d462…` or
`build/inventory-browser.json` `f2d080a8…`). It verifies `/graphql`
matches `/mcp` on `whoAmI`, `{ userAccount }`, and
`query($o:JSON!){evaluateGraphDelta(operations:$o)}` for both anonymous
and authenticated maintainer subjects, refuses `415` and eight malformed
JSON shapes (`400`), passes through invalid-bearer `401` without turning
it into `502`, and leaves the `1.51.0` archive path unchanged.

The optional identity binding controls issuer and peer support. A
reviewed switch can omit it. Both configurations passed the six
comparisons on 2a16d462. Changing the route during dispatch gave 503
even with the same bytes. The invalid token test uses userAccount
because whoAmI permits an anonymous result. The adapter in
publisher/graph-post.mjs is also inlined by package-common.mjs.
Reconstruction of the common slot source matched 55502ed6 byte for byte.

### Retired registration on the signed gateway

`node tests/common-mcp-slot.mjs` checks the exact POST path
`/oauth/register` on both bound origins. The kernel rejects it with
410 and the pinned image and ledger headers. An unbound slot, GET
on that path, and POST with a trailing slash stay blocked with 503.
The earlier private allowlist returned 503 even for the modeled
retirement response. The change affects the Testnet package manifest.
It leaves the raw image, measured distribution and serving switch intact.
J-23 and J-25 each passed in two Chromium contexts on the new package.

### On-demand operator support for `packageCommon`

`publisher/adapter.mjs` (`materializedOperator.activate`) now checks
`publisher-installation-request.json` for `oauthJwksSha256`:

- Common-slot packages (`packageCommon`) require matching
  `config.oauthKeys` (SHA-256 of canonical JSON) and the four-argument
  `await openMaterialized(image,edge,imageSha256,binding)` entry in
  `pinned.mjs` (plus matching `config.modelBytes` when provided).
- Legacy packages (`--model-materialized`) retain the exact three-argument
  check and refuse unexpected `config.oauthKeys`.

Run `node tests/common-operator-lifecycle.mjs` (from
`build/dispatch-model/` with `build/inventory-browser.json`) to verify
all five negative controls before signing, legacy activation,
interruption recovery to `1.51.0`, resume via `startWorkspace`, signed
`installation.json` export and `verifyHandoff`, clean stop, and
retirement.

### Offline shell and catalog bytes

The service worker refuses installation when any shell response
requires no-cache or no-store. The shared slot and reviewed switch
allow public revalidation for exactly seven shell GETs without query,
cookie, authorization, range or draft-key headers. On the slot the
response must also match the installed media type, body and pins and
have no Vary or Set-Cookie. The reviewed switch applies this rule to
static responses only. Recovery keeps its existing no-store policy.

For embedded catalog media, bare GET and HEAD resolve against the
selected image. The dynamic media route previously returned different
bytes on the private slot. These responses stay outside the shell cache.
Run `node tests/common-mcp-slot.mjs` and `node tests/cutover-graphql.mjs`.
Both passed the seven exact-body checks, eight cache exclusions,
binary body and empty HEAD checks, plus the existing transport tests.
Chromium 156 verified J-09 twice on the disposable package.

With #27 at f15d7725 and JOURNEYS pointing to its dispatch-model
directory, append `--navigation-root "$JOURNEYS"` to the common-package
command for inventory-browser.json. The e5be4969 package passed all
15 signed navigation cases, each in two fresh browser contexts, and
refused a different OAuth key commitment. The full private inventory
still requires all 37 on one installation.

### Separate MCP and OpenID JWKS on reviewed `openCutover`

On reviewed installations (`policy.route.mode === 'reviewed'`) with an
active `identity`, `publisher/cutover.mjs` now preserves the exact
four-key MCP namespace bytes and `"blake3:..."` `ETag` on
`/.well-known/jwks.json`, rewrites `jwks_uri` in
`/.well-known/openid-configuration` to `/oauth/identity/jwks.json`, and
serves the issuer's OpenID keys separately at
`/oauth/identity/jwks.json` (with full issuer validation, rotation, and
`405`/`503` checks). No runtime, `common-slot.mjs`, `package-common.mjs`,
or `1.51.0` archive changes are required.

Run `node tests/cutover-jwks.mjs [prism-27-dispatch-model]` (from
`build/dispatch-model/` with `build/measured-inventory-browser.json`
`2a16d462…` or `build/inventory-browser.json` `f2d080a8…`). Passing `#27`'s
`build/dispatch-model` directory runs `verifyAdmissionObservation('J-25')`
directly both without and with an active issuer.

### Release-specific deferred-journey scope (`1.52.0`)

Per the maintainer's `1.52.0` scope decision
(`#34#issuecomment-8033464498`), `verifier/release-journeys.mjs` exports
`deferredProviderJourneys`, `createJourneyDeferral`, and
`validateJourneyDeferral` for the `prism.release-journey-deferral.v1`
record. Default `37/37` enforcement is unchanged: omitting `deferral`
still rejects any incomplete browser journey and produces a
byte-identical `releaseBinding`.

When `config.deferral` (pre-built record) or `config.deferralScope`
(`prism.release-journey-deferral-scope.v1`: `type`, `version`, exact
`deferred` list, and `followUp`) is explicitly supplied in
`release-evidence-handoff.mjs`, `resolveHandoffDeferral` derives/checks
the exact nine-field `prism.release-journey-deferral.v1` record from the
canonical `reviewHostedBrowser` and `reviewPublisherMachine` report
bytes produced by that same verified replay (`browserReportSha256` is
the canonical report digest, distinct from a browser review index pin),
emits private `deferral.json` on `request`, embeds
`releaseBinding.deferredJourneys` into the signed DSSE statement, and
compares the full record on `verifiedRelease`. Setting both
`deferral` and `deferralScope` is refused as ambiguous. Only the three
deferred provider IDs (`J-28-multi-account-oidc-and-chatgpt-mcp-auth`,
`J-32-onboarding-oidc-link-and-verify`, and
`J-33-onboarding-assistant-connect` — keeping
`J-28-personal-prism-app-launch` strictly required) may remain
incomplete, and they must stay explicitly `incomplete`
(`sessionPassed: false`, steps `observed: false`, no `receipt`) with
`releaseReady: false`. All 34 remaining browser journeys and all 49/49
machine journeys on both engines remain strictly required.

`tests/release-journey-deferral.mjs` exercises the default strict
refusal, `deferralScope` derivation and full record comparison, the
positive deferred DSSE signature path, and negative controls using
disposable synthetic fixtures only (no live claims or release
signatures).
