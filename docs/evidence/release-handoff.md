# Release handoff evidence (PR #30, J-29)

Installed release: `build/dispatch-model/build/handoff-files-child.json`, SHA-256
`197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`.
Rebuilt candidate: SHA-256
`e2358ddf211c094c2407e4b263ac70a27524901aa77a4839abbdf486b7ea1d42`, 8,362,188
bytes, kernel `49ff4782f23b921191463a10e90b8243d63bf771568b6d4bc5712140e5e9babe`.

**This is a fixture run. The release stays on hold, and acceptance item 3 is
open.** See [Not covered](#not-covered).

It uses isolated workers, disposable accounts and the in-memory ledger from
`tests/fixtures.mjs`, on Node.js 22.24.0. The [Testnet image](#the-testnet-image)
uses a private SQLite ledger instead. No hosted publisher, hosted Prism or browser was used. The
results are in [release-handoff.json](release-handoff.json).

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
node --max-old-space-size=2500 tests/release-handoff.mjs
node --max-old-space-size=1900 bootstrap/release-models.mjs
node --max-old-space-size=2500 tests/release-handoff.mjs --release-models
node --max-old-space-size=2500 tests/release-handoff.mjs --testnet
node --max-old-space-size=2500 tests/release-handoff-network.mjs --rehearse
```

`--testnet` needs `build/publisher-testnet.json` from the
[#35 recipe](https://github.com/afflom/prism-console/pull/35), with SHA-256
`f200541f6506ee6ee498f0af9d3e78f1ddbe520646674adc326b71ac68a1a63e`. It also saves
the rebuilt candidate, which the last command needs.

The native engine takes about 4 minutes and the portable engine about 20. Each
runs in its own process with its own accounts and ledger. Add `--engine native`
to print one engine's results without writing the report.

The second run repeats every step on the image that #4 merged, with the
admission rules from #19 and the review step before signing. Its results are in
[release-handoff-integrated.json](release-handoff-integrated.json). The tables
below give the first run. [The newer rules](#the-newer-rules) lists what differs.

The revision adds a page with multi-byte text and changes one state transition,
so the interface, the page and the Wasm kernel all differ from the installed
release. Every count below was the same on both engines.

## 1. Private upload through MCP

The compiler planned five files in 25 parts of at most 32,000 bytes. The
interface model and `/manager-app.js` take 11 parts each.

| Check | Result |
|---|---|
| Stored | 679,472 raw bytes in 25 encrypted parts and one manifest, 26 ledger writes |
| Interruption | Stopped after 5 writes with the last reply lost. A new worker recovered all 5 parts with 0 writes, including one that the index returned late |
| Duplicate retry | All 25 parts sent again with `resume_artifact` and their receipts, 0 writes |
| Part size | 1, 1,024, 38,499 and 38,500 bytes stored. 0 and 38,501 refused with 0 writes |
| Character on the boundary | 2, 3 and 4-byte characters at each possible split of a 38,500-byte part, all read back exactly. One boundary in the planned `/manager-app.js` also moved |
| Slow index | One missed lookup recovered within the request. Two misses were refused, and the next request succeeded |

These files were also uploaded and read back by receipt from a cold worker:

| File | Raw bytes | Parts | Largest part | Ledger payload bytes |
|---|---:|---:|---:|---:|
| Interface model | 326,831 | 9 | 38,378 | 591,093 |
| `/manager-app.js` | 326,985 | 9 | 36,890 | 591,333 |
| `/index.html` | 196,686 | 7 | 38,500 | 357,375 |
| Workspace source model | 3,090,196 | 81 | 38,500 | 5,585,307 |
| Complete release bundle | 8,362,188 | 218 | 38,500 | 15,110,880 |

The first two use the widest part size that would otherwise split a character.
The console accepts files up to 8,388,608 bytes.

`put_artifact` is not idempotent. Repeating it stores a second record. The
first receipt still returned the same bytes. A client must retry with
`resume_artifact` to avoid the extra write.

## 2. Cold recovery and rebuild

The new worker had the installed release, the ledger and the account key. No
draft, bundle or receipt was passed to it. The check runs the review and submit
functions from the console script that this worker serves. Only screen updates
and the browser key store are replaced. The functions listed the draft, read all
25 parts by receipt, and sent the recovered checkpoint to the compiler as its
only revision input.

The rebuilt bundle matched the bytes from the independent assembler, which
starts from the reviewed installation and the edit list. Its kernel differs from
the installed kernel. The console then stopped with `Independent verification
pending. No assets were staged.` and wrote nothing.

Nine altered reviews were refused with 0 writes: changed content, a changed
manifest digest, a missing, unordered, oversized or repeated entry, an absent
record, exchanged receipts, and a receipt from an earlier draft. Another
account could not read a part. After a graph change was promoted, the same draft
was refused because its base revision had changed.

## 3. Staging and comparison

The console holds this release, so the check called the staging tools directly
with the fixture maintainer's key.

| Staged | Parts | Raw bytes |
|---|---:|---:|
| 39 of 42 assets | 173 | 5,454,601 |
| Complete bundle | 221 | 8,362,188 |
| Kernel head | 1 | |
| Total | 395 ledger writes | 13,816,789 |

Each encoded frame, tag, emission receipt, admission seal and signing input
equalled the one built independently from the reproduced bundle. A cold worker
read all 395 records back by tag. Each signature was verified, and the 221
bundle parts decoded to the candidate SHA-256.

**The set is incomplete.** Admission refused three files, so the comparison
refuses the release before submission:

| File | Refusal |
|---|---|
| `/artifacts/runtime-capabilities.json` | `HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN` |
| `/artifacts/standards-conformance-witness.json` | `UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN` |
| `/artifacts/capability-conformance-transcript.json` | `UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN` |

[`verifier/release-handoff.mjs`](../../build/dispatch-model/verifier/release-handoff.mjs)
refused 16 altered record sets, including altered, missing, repeated, unordered
and stale parts, changed tags, receipts, seals and signatures, another signer,
and the installed kernel in place of the rebuilt one. The staging service
refused 9 altered statements. Seven submissions were refused before a candidate
was recorded, including the incomplete release signed without preparation.

Each proposal row also carries `predicateSha256`, the SHA-256 of the canonical
staged predicate. The comparison recomputes it from the release bytes for all
395 rows. It refused a changed, exchanged or missing digest on a part, a changed
digest on the kernel head, a missing row, two exchanged rows and a row with
another part's receipt.

### Accepted by the service, refused only by the comparison

| Input | Service response |
|---|---|
| Kernel head that omits the last bundle part | staged |
| Kernel head with two bundle parts exchanged | staged |
| Submission with an interface part from the installed revision | `ready_to_sign` |
| Submission with 1 of 9 controller parts and no kernel head | `ready_to_sign`, and `prism_verify_countersign_closure` reports it verified |

A caller that skips the comparison is not protected from these four inputs. A
fix belongs in the admission rules and changes the release digest, so it is not
part of this change.

### The newer rules

On the image from #4, both engines gave the same outcome for all three evidence
refusals, all seven submissions and all four inputs in the table above. The
rules from #19 do not close those four gaps. The rebuilt candidate there is
`a980995845ce48a16edea18bab24106ece2d4a4d5803049f343dd826c21657ba`, 8,388,585
bytes. Three things differ:

- A superseded draft is stopped earlier, with `Refresh the draft parent.`
- A signed submission without the evidence is refused with every code in a normal
  reply, `admitted: false`. Clients must read that field. Nothing is written.
- The release is 23 bytes under the 8,388,608-byte limit, so a longer page title
  or text would not fit.

## The Testnet image

`--testnet` repeats every step on `f200541f`, the image planned for the hosted
Testnet. **This is still a fixture run.** Requests enter through the generated
translator, as in the #35 tests. It resolves its kernel from signed fixture
records and reaches the workspace ledger only through a private service binding
on a SQLite file. Each cold worker opens the file again. The results are in
[release-handoff-testnet.json](release-handoff-testnet.json).

The rebuilt candidate is
`3179d9e5e9357e319f7c51b53fd92595f802a92bcc425a1ec23fc733a2b21a15`, 8,360,028
bytes, kernel `d740b3acff781ac25fb4659631868920ad186b127ce1f3cb066d213d25bab903`.
Both engines stored 25 private parts, staged 393 parts and one kernel head, and
read all 394 records back. All refusal cases ran, and all 1,615 `/mcp` responses
on each engine carried the ledger digest. No workspace request reached the public
ledger.

The three evidence refusals, the seven submissions and
[the four inputs](#accepted-by-the-service-refused-only-by-the-comparison) that
only the comparison refuses gave the same outcome as on the image from #4,
including the first two differences listed above. These points are specific to this
image:

- Cuts at 32,000 bytes do not fall inside a character here, as on the image from
  #4. The wider uploads cover that case.
- The staged records are read from the private ledger, not by the translator. Its
  own ledger reader serves the public release records only.
- Staging and promotion write to the private ledger, and the kernel comes from
  the public one. The unchanged kernel after them shows that separation. It does
  not test activation.
- The translator answers `/media/layers.mp3` with 404 because the kernel handles
  every `/media/` path. The image from #4 does the same. The other 41 files were
  served as installed.
- The first image, `5195b768`, could not countersign a staged part, because its
  private transport had no single-record read. This check found that. #35 fixed it
  in `f200541f` and tests it in
  [`slot-countersign.mjs`](https://github.com/afflom/prism-console/blob/739c1ef/build/dispatch-model/tests/slot-countersign.mjs),
  which passed here on the package with manifest `6d4f63ef…`. Closure of a head
  with more than 64 tags needs the change in #48, which this image does not have.

## The proposed replacement package

`--replacement` repeats every step on `574b3a3e`, the package proposed on #35 to
replace `f200541f`. **The operator has not selected it, so this is a compatibility
check only.** The results are in
[release-handoff-replacement.json](release-handoff-replacement.json).

- Both engines rebuilt `bbe75866596437120b31605bc7693cac2c14accc93a077240b8ad2a3131758dc`,
  8,363,355 bytes, kernel `9cfb08a0…`. That is the successor published on #30 from the
  compiler alone.
- Both staged 221 bundle parts, 173 file parts and one kernel head, and matched all 395
  records. The published count of 398 includes the three evidence files, which are
  refused before staging as before.
- **The service now refuses all four inputs that only the comparison used to refuse:**
  a head without its last part, a head with exchanged parts, a part from the installed
  revision, and one of several controller parts. The head coverage from #48 does this.
- A wrong receipt is refused too, but for the missing head, before the receipt is read.
  So this run does not show the receipt check on its own.
- **Isolated receipt check:** [`tests/release-handoff-receipt.mjs`](../../build/dispatch-model/tests/release-handoff-receipt.mjs)
  stages an otherwise complete disposable inventory (1 kernel head, 4 bundle parts and 11 required assets —
  16 records total) on `574b3a3e` with isolated fixture keys and ledger
  ([`release-handoff-receipt.json`](release-handoff-receipt.json)). On both `native` and `portable` engines:
  - `receipt_absent_from_ledger` and `head_receipt_absent_from_ledger` fail at `submit` with
    `OUT_OF_BAND_STAGING_FORBIDDEN` (`Staged artifactUuid not anchored in Rekor transparency log`, `0` writes).
  - `receipt_for_another_file` fails at `submit` with `OUT_OF_BAND_STAGING_FORBIDDEN`
    (`Rekor chunk payload digest or path does not match stagedArtifact`, `0` writes).
  - The unisolated single-file `headless_control_masked` case fails at `prepare` with
    `INCOMPLETE_RELEASE_ARTIFACT_CLOSURE` (`0` writes), confirming why the earlier check was masked.
  - The healthy `complete_disposable_control` inventory is admitted (`1` write).
  Reproduce with `node --max-old-space-size=2400 tests/release-handoff-receipt.mjs --bundle /path/to/publisher-studio-review.json --out ../../docs/evidence/release-handoff-receipt.json`.
  No hosted publisher was contacted and live pins stay on `f200541f`.
- 36 altered copies of the report were refused.

The [local network rehearsal](release-handoff-replacement-network.json) uses request
`e7f78247`. It checked 950 responses, made 421 ledger writes and matched 395 records.

The receipt contract stays the same, and the two packages do not mix. In both
directions the runner refused a receipt with the other package's image, its request, or
both, and the other package as the expected image. A hosted run refuses `574b3a3e`
until the operator pin moves. Switching needs the two pins here to change together with
#35 and #46.

## The replacement after the account ownership fix

`--ownership` repeats every step on `0305ecf7`, the same package with the
[corrected ownership check](https://github.com/afflom/prism-console/blob/2f614371/docs/evidence/ownership-installation.md).
**The operator has not selected it either.** I rebuilt it from #8 at `e660ef8` and #35 at
`7fbcfad`, and got the published bytes: `ec60d712`, `341c2a63`, then `0305ecf7`. The results
are in [release-handoff-ownership.json](release-handoff-ownership.json).

- Both engines rebuilt `a7391fda0d75d0a70b5eff1a08401f83c369a524874eebad590de5958e59046d`,
  8,364,871 bytes, kernel `abcb9cb1…`.
- Both staged and matched all 395 records: 394 parts and one kernel head. The three
  evidence files are refused before staging as before.
- The service refused all seven faulty submissions, and all four incomplete ones that the
  first package accepts. No workspace call left the private ledger.
- 36 altered copies of the report were refused.
- The isolated receipt check passes on both engines with the same outcomes as on
  `574b3a3e`: `node tests/release-handoff-receipt.mjs --bundle build/publisher-studio-ownership.json`.

The pins for a hosted run stay on `f200541f`. This package has no installation request
with a private ledger yet, so the network rehearsal was not repeated.

## The image with modeled review rules

`--handoff-review` repeats every step on `8b7d41de`, the [#8 image](https://github.com/afflom/prism-console/blob/migration/handoff-model/docs/evidence/handoff-review.md)
whose review rules come from the source model. The native and portable runs each
passed on their own with `--engine`. Both stored 25 private parts, refused all 9
altered private reviews and all 7 submissions, and compared 394 staged records. The
run needs `build/handoff-review.json` from that branch. It is not part of a release.

## Runner for the hosted run

The runner now checks the [#35 request](https://github.com/afflom/prism-console/blob/0510b211/docs/evidence/publisher-installation-request.json)
with digest `5ef3fdc3` and image `f200541f`. The [current package checks](https://github.com/afflom/prism-console/blob/0510b211/docs/evidence/f200541f/slot-countersign.json)
cover the private receipt read that failed on the previous image.

For the current local rehearsal, the native fixture ran through the cold
review rebuild. The unmodified network runner then rebuilt the same candidate
from the recovered draft, compared it byte for byte and staged it on SQLite.
The candidate was 8,360,028 bytes with SHA-256
`3179d9e5e9357e319f7c51b53fd92595f802a92bcc425a1ec23fc733a2b21a15`.
The three missing evidence files still prevent submission. This run covers
the network path only. The [Testnet report](release-handoff-testnet.json) covers
every step on both engines for the same image.

[`tests/release-handoff-network.mjs`](../../build/dispatch-model/tests/release-handoff-network.mjs)
runs the upload, readback, rebuild, staging and comparison over HTTP. **It has not
been run against a hosted installation.** It never submits, approves or promotes.

```sh
node tests/release-handoff-network.mjs --config "$CONFIG" --dry-run
node --max-old-space-size=2500 tests/release-handoff-network.mjs --config "$CONFIG" --stage "$STAGED"
node --max-old-space-size=2500 tests/release-handoff-network.mjs --config "$CONFIG" --compare "$STAGED" --records "$EXPORT"
```

Keep these files outside the checkout. The configuration has exactly these fields:

| Field | Value |
|---|---|
| `origin` | HTTPS origin of the installation |
| `receipt` | Path of the installation receipt from the Foundation operator |
| `receiptSha256` | Receipt digest, obtained from the operator over a separate authenticated channel |
| `ledgerSha256` | Private ledger digest |
| `identities` | Path of `{author:{subject,jwk},other:{subject,jwk}}`. The installation must list `author` as a maintainer |
| `candidateSha256` | Rebuilt candidate from the fixture run, `3179d9e5…1a15` |

The runner checks all of them before its first request. It refuses the stable
host, and it stops at the first response without the expected `x-prism-ledger`.
It then compares all 42 files with the pinned image before it writes. A hosted
run stores about 420 records on the Testnet ledger. An interrupted run keeps the
receipts of what it wrote. It does not resume.

No worker tool we tried returns a staged record before submission. The operator
must therefore export the 394 records by receipt, as
`{type:"prism.testnet.ledger-export.v1",ledgerSha256,entries}`, where `entries` is
the reply of `/api/v1/log/entries/retrieve`. The comparison checks each signature
and byte. It relies on the operator that the export came from that ledger.

The [local rehearsal](release-handoff-network.json) served the same worker from
127.0.0.1 with a private SQLite ledger and a sample receipt. It used the native
engine. It checked 948 responses, made 420 ledger writes and compared 394 records.
It refused 33 altered inputs, including a receipt from the replacement package, a
wrong receipt digest, another or missing ledger header, the stable host, each missing
field, a redirect, another image and an altered export. The review refuses this record as a hosted observation.

## Graph-only submission

A second maintainer approved and promoted the same graph operations with no
staged artifacts. `deployApprovedRelease` returned `promoted: true`, and the
workspace moved from version 1.52.0 to 1.53.0. The production edge resolver then
read the fixture ledger from a cold worker. It returned the installed kernel and
all 42 installed assets before staging, after staging, and after this promotion.

As a control, the check wrote the rebuilt bundle to the ledger under the
activated record types. The resolver then returned the candidate. No Prism
operation issued those control records.

The promoted version label therefore does not mean that a new kernel is served.

## Not covered

- A complete staged release, an accepted release submission, approval of a
  release with a kernel, and activation through a Prism operation.
- Approval or promotion of the two faulty candidates that the service accepted.
- A publisher-backed Testnet, the hosted ledger, real index delays and real
  duplicate handling by Rekor. The runner above is ready for it, but needs the
  authenticated receipt, the ledger digest, an admitted maintainer and the
  operator's export.
- The limits of a hosted worker, such as CPU time for the rebuild.
- The browser. The console functions ran in Node.js.
- An independent assembly of the image from #4 or of the Testnet image. The
  assembler here recognizes the contributor lineage only.
- The reviewed bundle from
  [#8](https://github.com/afflom/prism-console/pull/8), and the 1.51.0 to 1.52.0
  step in [#38](https://github.com/afflom/prism-console/pull/38). Repeat this
  run on that bundle when it is final.

## Checks on this report

The reviewer states each required condition separately from the run. It refused
all 33 altered copies of the report, and all 36 for each of the two Testnet images.

### On-demand installation

Use `node --max-old-space-size=3200 tests/release-handoff-network.mjs --modeled --config "$PRIVATE_CONFIG" --dry-run`.
Keep the same selectors for `--stage STATE` and `--compare STATE --records EXPORT`.
The private JSON configuration has the following fields.

* `bridge` and `reviewRoot` are absolute trusted dispatch-model paths for #35 and #31.
* `model`, `base`, `packageDirectory`, `installation` point to the public model,
  reviewed Studio base, deployed package and #35 exported installation.json.
* Supply the independent operator public JWK as `authorizationKey` and the
  active selection as `pins` (origin, imageSha256, requestSha256,
  packageManifestSha256, slotSha256 and ledgerSha256).
* `candidate` is the exact bundle from the installation for the edits in
  tests/handoff-edits.mjs. Supply its independent `candidateSha256` and the
  private `identities` file used by the fixed-image command.

The signed recovery and the independent rebuild of both images precede
loading account keys. The complete installation binding must match again
at comparison. Keep all three output files private.

Run `node --max-old-space-size=3400 tests/modeled-release.mjs "$BRIDGE" "$REVIEW_ROOT"`
to exercise the selector without network requests. The fresh issuer run
reproduced dd10b701 and child fd443ed6, rejecting ten changed inputs.
This check ends before staging or submission.

Pass `--stage` to run the full multipart staging and SQLite ledger-export
comparison rehearsal over `--rehearsal-loopback` (strictly
`http://127.0.0.1:<port>`, recorded with `scope: "local-rehearsal"` and
refused as a `publisher-testnet` report; omitting `--rehearsal-loopback`
keeps `--stage` and `--compare` strictly HTTPS):

```sh
node --max-old-space-size=3400 tests/modeled-release.mjs "$BRIDGE" "$REVIEW_ROOT" --stage
```

Verified locally against `#35` `origin/main` (`c6179d3`) and `#31`
`2cd917e7` (`dd10b701` → `fd443ed65648a90c4adf3af777f1aace66ed00c0bb74d37ce776d570cfec8625`):
- `uploadParts`: `25` (dropped 5th reply recovered, duplicate retries idempotent, private readback & cross-account denial passed, `publishedConsole` held submission and reproduced `fd443ed6`)
- `responses`: `950` ledger-checked responses
- `stagedReceipts`: `395` (`394` parts + `1` kernel head), `proposalRows`: `395`
- `evidenceRefused`: `/artifacts/runtime-capabilities.json`, `/artifacts/standards-conformance-witness.json`, `/artifacts/capability-conformance-transcript.json`
- `compareRefusals`: `5` (missing entry, altered attestation, wrong `ledgerSha256`, swapped entries, wrong installation `receiptSha256`)
- `releaseReady`: `false`, zero credentials in output, no submission or approval.

### Complete vs incomplete outcomes and `#38` inventory order

`stageRelease`, `compareHandoff`, and `reviewNetworkHandoff` distinguish
`outcome: "incomplete-evidence"` (default, strictly requiring the three
`evidenceRefused` paths and forbidding submission inventory) from
`outcome: "complete"` (pass `--complete` and optional `--inventory-out`
to `tests/release-handoff-network.mjs`).

For a complete staging, `inventoryReceipts(plan, records, publicKeyRaw, installed)`
reruns `compareStaging` and `requireClosure`, places the kernel head
first, orders all chunks in exact `plan.parts` (`stageInputs`) order,
and records only the redacted `inventoryOrder` digest in the report
(never raw envelopes). For any incomplete staging, `inventoryReceipts`
throws and produces no usable submission.

```sh
node tests/complete-inventory-handoff.mjs "$STABLE"
```

Verified on the 397-record signed control (`197b975a`, head last in the
stage log) against `#38` `inventory()` (`35990560`): complete ordering
passed (397 receipts, head first, `stageInputs` order), raw head-last
order failed `#38` `inventory()`, six valid-signer head mutations
(missing/changed `modelKappa`, `compressionModelKappa`, `abi`) failed
both `compareStaging` and `#38` `inventory()`, and the incomplete
negative case was refused by `inventoryReceipts` and
`reviewNetworkHandoff(..., { expectComplete: true })`.

### Real-TLS HTTPS J-29 rehearsal with `#31@9c2e05b3`

`verifier/modeled-release.mjs` accepts an optional `changes` array
(forwarded to `#31`'s `verifyOriginInstallation` pins; `#35`
`verifyHandoff` still receives only the 6 selection fields).
`--rehearsal-loopback` accepts `http://127.0.0.1:<port>` or
`https://127.0.0.1:<port>` while keeping `scope: "local-rehearsal"` and
refusing `publisher-testnet` review.

Verified over real TLS HTTPS against `#35` `origin/main` (`c6179d3`) and
`#31` `9c2e05b3` with `changes: ["kept-audience","modeled-replay","separate-issuer"]`
(`dd10b701` → `fd443ed65648a90c4adf3af777f1aace66ed00c0bb74d37ce776d570cfec8625`):
- Explicit wrong/incomplete `changes` lists (`[]`, `["kept-audience","modeled-replay"]`) refused.
- Untrusted CA (`NODE_EXTRA_CA_CERTS=other.pem`) refused before any staging write (`rows: []`).
- Full multipart flow over trusted disposable CA (`operator.pem`): `uploadParts: 25`, `responses: 950`, `stagedReceipts: 395` (`394` parts + `1` head), `proposalRows: 395`, `outcome: "incomplete-evidence"`, `complete: false`, `closure: "Incomplete evidence: /artifacts/runtime-capabilities.json, /artifacts/standards-conformance-witness.json, /artifacts/capability-conformance-transcript.json"`, `compareRefusals: 5`, `releaseReady: false`, zero credentials leaked.

### Canonical `--inventory-out` export

`encodeInventoryReceipts(ordered)` in `verifier/release-handoff.mjs` computes
`canonical(ordered)` once and returns both the exact bytes and their SHA-256
digest (`inventoryOrder.digestSha256`). In `tests/release-handoff-network.mjs`,
`--compare` refuses `--inventory-out` on incomplete stagings before creating
any file, and writes the exact canonical bytes to a fresh private file
(`{ mode: 0o600, flag: "wx" }`) only after `reviewNetworkHandoff(...)` passes.

Verified:
- `tests/complete-inventory-handoff.mjs "$STABLE"` (397-record signed control,
  `197b975a`): on-disk bytes `25,471,336` match `inventoryOrder.digestSha256`
  (`cf67b3c2…f477`), canonical round-trip, mode `0600`, `EEXIST` refusal, and
  `#38` `inventory()` (`35990560`) pass on parsed on-disk bytes.
- Real CLI `tests/release-handoff-network.mjs --modeled --compare --records --complete --inventory-out`
  on synthetic 398-record signed export of `fd443ed6` (using `#35` `origin/main`
  `41722bc`, `#31` `9c2e05b3`, `#38` `35990560`): on-disk bytes `25,436,015`
  (vs pretty JSON `25,457,907`), mode `0600`, `#27@af441fc2` `open(bytes, pin)`
  check pass, `#38` `inventory()` pass, `EEXIST` refusal, and incomplete
  exports refused without creating any file.
