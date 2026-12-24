# Browser journeys on the contributor child

[Per-step report](browser-journeys.json) covers 158 controls across 37 reviewed IDs. The first 28 IDs and the nine additions are listed separately. MJ-38 and the later J-26 through J-33 use their full graph identifiers. The numerical prefixes for J-26, J-27 and J-28 each refer to two different journeys.

Ten suites ran in isolated directories with fresh Chromium sessions against one contributor build. Each suite saves private raw observations locally. The public report records only hashes, control names and outcomes. A passing suite can include an expected denial. It cannot attest to a live account, publication or provider exchange.

The signed-in diagnostic returned 36 passing IDs. J-29 rebuilt five files from 25 parts and refused a changed manager part. Independent verification remained pending, so release staging did not occur. The evidence review counts 32 fixture journeys as observed and five as incomplete. J-24 stopped before deployment. The original J-28 authorization test and J-32 used a simulated identity provider. J-33 used a disposable agent. These fixture outcomes must be replaced with publisher and provider observations on the same subject before sign-off.

The [MJ-38 proof](flow-resume.md) exercises encrypted recovery and single delivery. The signed J-26 run reopened the private draft, submitted the rebased operations, confirmed the public queue and observed dismissal. Its report hash is in the inventory. Follow [#29](https://github.com/afflom/prism-console/pull/29) for the multi-author checks and [#30](https://github.com/afflom/prism-console/pull/30) for complete staging.

After the contributor build, run in build/dispatch-model.

```sh
export CHROMIUM=/usr/bin/chromium
node tests/reviewed-browser.mjs
node tests/browser-inventory-review.mjs --diagnostic
node tests/browser-inventory-review.mjs
```

The last command exits 1 while evidence is incomplete. Review pins cover the complete journey definitions and bundle. Removing or substituting an ID, duplicating or omitting an outcome, changing a postcondition, reporting a failed postcondition as success or switching the candidate fails verification. The anonymous probe review separately rejected 137 altered observations and a substituted UI model.

## Integrated compiler and SCM

The [second report](browser-integrated.json) covers the same 37 IDs on SHA-256 5d28454653f4c8d950093bcdeac62025e92fd8a9070776baa4c0440309dcef4b. It uses the [#8 build](https://github.com/afflom/prism-console/blob/54e13ee/docs/evidence/runtime-admission.md). Run the integration bootstrap in that checkout and copy build/runtime-integration.json to the same relative location here. Export `PRISM_REVIEW_IMAGE=runtime-integration` before the three commands above. Reports and private logs go to a separate directory. Omit the variable for the contributor build.

Two new page buttons initially had no action bindings. The signed-in run exposed this through J-13 and J-17. Both passed after the fix. The [#29 queue checks](collaborative-scm.md) informed the new rebase scenario. A draft on an unknown parent stays private. For the successful path the test supplied an unrelated promoted ancestor through the fixture history reader and required confirmation naming both revisions. The browser submitted the graph operations and dismissed the draft. A separate attempt to submit the full image stopped before staging. All ten suites completed, 36 signed-in cases passed, and the strict review still returned 1 with the same five gaps. The final run rejected 137 altered observations and all seven inventory and postcondition mutations.

After memory pressure interrupted concurrent runs, affected suites were repeated in fresh processes. The runner now invalidates a suite's earlier receipt before a retry, propagates suite failures and rejects unknown suite and image names.

## Same-image machine replay

The [integrated machine record](machine-integrated.json) comes from the #28 runner on the same 5d284546… bytes. Its independent verifier accepted 49 IDs on both engines across 649 requests and 99 sessions. It rejected 24 altered reports. Across 36 shared actions, 10 outcomes differed between direct GraphQL and MCP. Directory agent account reads returned 401 versus 200 and parameterized admission returned 502 versus 200. These match [the original discrepancies](machine-journeys.md). They remain open.

Together the two inventories contain 85 unique IDs. MJ-38 appears in both with the same three steps. The paired review checks redacted summaries after the separate raw checks. It rejects a substituted build, an omitted journey, a changed shared step, engine disagreement, a hidden browser gap and an omitted discrepancy.

```sh
CHROMIUM=/usr/bin/chromium node --max-old-space-size=1900 tests/machine-journeys.mjs --bundle build/runtime-integration.json
node verifier/machine-journeys.mjs
PRISM_REVIEW_IMAGE=runtime-integration node tests/paired-journeys.mjs
```

New non-baseline runs write the summary to build/machine-evidence.json. The last command checks the published summary pair. Run without PRISM_REVIEW_IMAGE for the original pair. No hosted run is claimed.

## Expanded runtime and Studio correction

Running #8's 89efdfd3… image exposed a new failure before saving the compiler handoff. The [expanded inventory](browser-expanded.json) records J-26 as incomplete along with the five earlier gaps. The emitted Studio numeric reader constructed a regular expression. The admission script rule correctly stopped the handoff with BRITTLE_ADMISSION_PATTERN_FORBIDDEN.

The replacement uses JSON.parse, refuses leading and trailing whitespace and accepts only finite numbers. It rejects nonnumeric JSON, hexadecimal, incomplete exponents and invalid leading zeros. The row editor still refuses unsafe integers. The updated standalone Studio rebuild passed 110 checks and rejected all 19 mutations, including a loose numeric parser. The installer also applies [the #35 kernel-head correction](https://github.com/afflom/prism-console/blob/15a71e4/build/dispatch-model/bootstrap/publisher-head.mjs) to the same controller. It checks the whole emitted manager against the two intended changes and the updated UI model digest.

Reproduce using the unmodified runtime-expanded.json built by [#8 at a33a3b5](https://github.com/afflom/prism-console/blob/a33a3b5/docs/evidence/runtime-admission.md#follow-up-to-the-callback-review). Copy that file to build/dispatch-model/build here. From build/dispatch-model run

```sh
node --expose-gc --max-old-space-size=1900 tests/studio-types.mjs
node tests/studio-types-mutations.mjs
node --max-old-space-size=1900 bootstrap/studio-handoff.mjs
node --max-old-space-size=1900 bootstrap/studio-handoff.mjs --publisher-head
node --expose-gc tests/stage.mjs --bundle build/combined-handoff.json
```

| Variant | SHA-256 |
|---|---|
| Studio only | 6e22e12603411e93ac0a787d2b4b6f42de2c00018cd8a7a0917226c1f634f962 |
| Studio and publisher head | 1497af91cb96844fcb7557fe88d8a802af7667542dfcd2318e843d71c1b9728b |

The 8,343,944-byte combined image passed 86 stage checks per engine. The [unsigned live response checks](combined-head-publisher.json) verified version 1.52.0 and the descriptor for all 217 bundle references against the stable 1.51.0 parent. The [isolated SCM run](combined-head-fixture.json) verified the generated manager's pre-signing logic and rejected eleven altered inputs with zero writes. These are separate checks. No chunks were staged and no head was signed.

To reproduce the head checks use an isolated checkout of #35 at 15a71e4. In verifier/publisher-images.mjs point the scm entry to the combined file and digest in the table, using the name combined and copying the file to build/publisher-combined.json. In build/dispatch-model run `node tests/publisher-scm.mjs`. The online check `node --use-env-proxy tests/publisher-head.mjs --scm --live` sends the hashes and version for assembly, checks the parent before and after and saves a local unsigned response. Keep the full response out of public evidence.

### Browser run on the corrected image

The [combined report](browser-combined.json) passed all ten suite processes. J-26 recovered the private draft and checked submission and dismissal. J-29 reproduced the edited bytes and refused a corrupt part, then stopped before staging because independent verification was pending. The review counts 36 signed-in results and 32 independently observed fixture journeys. The same five hosted gaps remain. The strict command returns 1.

The [standards comparison](handoff-standards.json) tests MJ-48 on three pinned images. The 89efdfd3… machine replay failed independent review with the additional UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN finding on manager-app.js. Both corrected images eliminated that finding on both engines. All three images still have two missing witness findings and the runtime and graphical refusals. The original expectation for MJ-48 remains unchanged.

```sh
export PRISM_REVIEW_IMAGE=combined-handoff CHROMIUM=/usr/bin/chromium
node tests/handoff-standards.mjs
node tests/reviewed-browser.mjs
node tests/browser-inventory-review.mjs --diagnostic
node tests/browser-inventory-review.mjs
```

### Machine review of the same combined bytes

The [combined machine summary](machine-combined.json) records 98 observations of 49 journeys, 669 requests in 103 sessions and all 33 tools. The independent review refused 24 altered reports. The browser and machine inventories share MJ-38, giving 85 unique IDs. The paired review refused six inconsistent summary pairs. Both previously reported direct GraphQL differences remain visible in the 36 shared-action observations. These results use disposable principals and local worker processes.

Use a fresh build directory for the following run. The init command creates an exclusive run ID. The five parts use disjoint request and session ranges. The review command combines only observations with the matching run ID and candidate bytes, then writes the redacted summary to build/migration-combined-1497af91/machines.json. The paired check compares the published redacted reports.

```sh
export PRISM_REVIEW_IMAGE=combined-handoff CHROMIUM=/usr/bin/chromium
node tests/combined-machines.mjs init
for part in native revisions reads heavy shared
do
  node tests/combined-machines.mjs "$part" || exit 1
done
node tests/combined-machines.mjs review
node tests/paired-journeys.mjs
```

## Installation identity

The combined machine review now emits `environment.ledger` as `fixture` alongside its fixture scope. Rechecking the five local parts yielded the same 49 IDs and 669 requests. The only change from the archived machine summary is this explicit fixture label. The archived report stays byte-identical for the #34 historical comparison.

For a hosted run, verify the publisher installation receipt independently. Use [observePublisherLedger](../../build/dispatch-model/verifier/publisher-ledger.mjs) with its redacted identity and each session's own MCP response headers. Both the browser and machine summaries must carry the observed identity in `environment.ledger`, with the publisher, installation receipt digest and ledger digest matching #34. Machine scope must be `publisher-testnet`. The combined fixture runner cannot set that scope. The paired test rejects missing or changed headers and a browser-only identity paired with the fixture machine report.

## Hosted replay for the isolated publisher

[The hosted reviewer](../../build/dispatch-model/verifier/hosted-browser.mjs) is separate from the fixture inventory. It consumes actual browser records after independent review. It does not log in, perform promotion, attest provider activity or convert the 32 fixture observations into hosted results. Start with an empty index for the verified slot. Every missing, failed or mismatched row stays incomplete. All 37 independent results are required to pass this browser check. The machine review, publisher approval and release gates still apply.

Use the build/dispatch-model directories from [#35 at 5c2ec1b](https://github.com/afflom/prism-console/blob/5c2ec1b/docs/evidence/publisher-bridge.md#checking-a-returned-receipt) and [#38 at 731d6f1](https://github.com/afflom/prism-console/blob/731d6f1/build/dispatch-model/verifier/stable-release.mjs). Keep the evidence folder outside the checkout. The Foundation operator supplies the current installation receipt digest and trusted directory independently of the browser. The reviewer checks the original traces, identity, outcomes and external receipts, then provides the current review index digest independently. Never obtain either pin from the submitted folder. The checks bind those attestations to exact bytes. They cannot establish the independence of the sources.

From build/dispatch-model, with PRISM_RECEIPT_PIN, PRISM_BROWSER_REVIEW_PIN and PRISM_TRUSTED_DIRECTORY (private directory **file** path) supplied separately, run

```sh
node tests/browser-hosted.mjs "$BRIDGE_MODEL" "$STABLE_MODEL" "$PRIVATE_EVIDENCE"
```

The command reads installation.json and review.json. Other files are addressed by lowercase SHA-256 of their [canonical JSON](../../build/dispatch-model/verifier/canonical.mjs) bytes, named DIGEST.json with no newline in the file. It writes a new build/browser-hosted-DIGEST.json using the review index digest, refuses overwrite and exits nonzero on incomplete coverage. Only the redacted summary is for review. Keep provider identifiers, session tokens, signatures and private directory contents out of GitHub.

### Replay separate captures from the same installation

For example, retain J-30 with `--j30-evidence` when starting the provider
launcher and record J-32 in a second private directory during that same run.
Independently review each index and its referenced files. Keep the verified
installation receipt in `$PRIVATE_EVIDENCE/installation.json` and the usual
installation, package, successor and directory inputs outside both captures.
Supply absolute paths and independently approved SHA-256 values in a private
environment variable. The following example uses placeholders.

```sh
export PRISM_BROWSER_REVIEW_PARTS='[
  {"folder":"/private/j30","reviewPin":"J30_INDEX_SHA256"},
  {"folder":"/private/j32","reviewPin":"J32_INDEX_SHA256"}
]'
unset PRISM_BROWSER_REVIEW_PIN
node tests/browser-hosted.mjs "$BRIDGE_MODEL" "$STABLE_MODEL" "$PRIVATE_EVIDENCE"
```

This preview exits 1 and writes no report. Independently reproduce the
printed digest by sorting the union of the reviewed rows in policy order
and hashing the canonical index with the shared type, subject and engine.
After comparison, export the verified digest as `PRISM_BROWSER_REVIEW_PIN`
and repeat the command. The two journeys alone leave 35 incomplete and
exit 1. Unset `PRISM_BROWSER_REVIEW_PARTS` for single-index replay.

Each directory must independently supply every referenced record. Overlaps,
different Chromium versions, different installation subjects, invalid rows
and cross-capture session reuse fail review. Never combine a smoke run with
a later holder session. For in-memory handoff, `composeBrowserReviews` returns
the ordinary index bytes, digest and trace loader. Compare the digest with
the independent pin before passing these inputs and any successor bytes to
the release verifier. All existing browser and release checks still apply.

### Reviewer input contract

- The subject contains imageSha256, slotSha256 and ledger from #35's verified result. ledger.installationSha256 is the authenticated receipt digest. The image is 5195b768. Review all records against this one subject.
- review.json contains type prism.browser.review.v1, subject, engine (Chromium and its four-part version), and rows. Each row contains id, receipt (observation file digest) and expectedOutcome. Independently derive expectedOutcome from canonical `{id,postcondition,observed}` using the reviewed graph and expected redacted outcome. Do not copy a pass flag from the application.
- Each prism.browser.observation.v1 record contains type, subject, id, postcondition, session, readback, steps and facts. Start separate clean sessions for the action and the readback. Each contains a distinct hashed id, clean and passed booleans, ledgerHeaders collected from the relevant worker responses, and trace. The trace file contains `{id,subject,session,postcondition,observed}` with session set to that session digest. Both observed objects must match the independent expectation. Include the same facts within observed for the five cases below.
- Steps are in exact graph order. Each contains control, observed and trace. Its trace file contains `{id,subject,session,control,observed,evidence}` with the initial session digest, observed true and evidence set to the digest of the underlying action evidence checked by the reviewer. No trace may substitute for another step or clean session.
- The [disconnected controls](../../build/dispatch-model/tests/browser-hosted-review.mjs) show exact field names. Use empty facts for other rows. For these five journeys obtain the following additional observations.

| Journey | Independent evidence |
| --- | --- |
| J-24, #17 | HTTP 200 preview without DHT fallback, isolated promotion, matching write and causal read digests, installed image readback and unchanged stable |
| J-28 multi-account, #12 | Live ChatGPT authorization for two distinct linked account fingerprints, corresponding bearer subjects and no summary drift |
| J-29, #30 | Web agent and browser rebuild, graph submission and the digest of the file containing the signed head followed by every ordered part receipt. #38 checks the full inventory against the trusted directory and installed bytes. Include the head predicate digest and part count. |
| J-32, #12 | Live Google issuer, audience, subject and nonce checks, contact-only unproved email and HTTP 401 on the same session after unlink |
| J-33, delegation | Distinct owner, assistant and other user fingerprints, same grant at reconnect and revocation, permitted owner action and denials across users and after revocation |

### Offline regression evidence

```sh
node --max-old-space-size=2400 tests/browser-hosted-review.mjs "$BRIDGE_MODEL" "$STABLE_MODEL"
PRISM_REVIEW_IMAGE=combined-handoff CHROMIUM=/usr/bin/chromium node tests/browser-inventory-review.mjs --diagnostic
```

The synthetic run used disposable signatures for 395 parts plus the head. It exercised empty, 32-row and complete inputs in memory and refused 35 alterations. No simulated hosted report was saved. The separate diagnostic still reports the original five gaps. No hosted journey is credited by these tests.

### Reconciling provider recovery with #12

The independent reviewer may include providerReview in the J-32 index row. This is the SHA-256 of a separate canonical [provider recovery record](../../build/dispatch-model/verifier/provider-recovery.mjs) stored as DIGEST.json alongside the observation. It binds the exact journeyReceipt and subject. Use the [synthetic example](../../build/dispatch-model/tests/provider-recovery-inputs.mjs) for field names only. Supply opaque, run-specific fingerprints for the account, provider subject, contact, browser sessions, attempts and proofs. Never record provider tokens, email addresses, or raw identities. Check each trace against the original evidence privately before pinning the index.

The five ordered events must show the following.

1. A successful live Google login using the original browser and linked MCP session.
2. Recovery of the same verified identity and separate unverified contact in another browser before unlink.
3. Unlink in that second browser with the contact retained and owner custody still authenticated.
4. Immediate HTTP 401 on the original MCP session with the link-revoked reason.
5. HTTP 401 with the same reason after a fresh sign-in for that provider subject in a third browser with a new attempt, proof and session.

Each observation carries the checked ledger header and its own evidence digest. A valid paired review adds providerRecoverySha256 to the redacted J-32 outcome. A submitted but inconsistent pair leaves the journey incomplete. Without this optional companion the J-32 result covers the original session only and cannot establish #12's separate-browser recovery or fresh-login criterion. The independent reviewer must verify the live provider proof and the server response. Comparing fingerprints cannot establish either on its own.

The same disconnected test now refuses 59 alterations in total, including 24 provider changes. The provider cases include a stale proof, crossed sessions, an unrelated owner, a changed contact, a different ledger and a denial caused by expiration. No provider account or live installation participated.

#### Shared projection from #12 reports

[`projectProviderLinkReport`](../../build/dispatch-model/verifier/provider-recovery.mjs) bridges #12's `prism.provider-link.hosted.v1` format (`sha256:`+16 hex identifiers for `owner`, `providerSubject`, `contact`, and `verifiedEmail`) into #27's `prism.provider-recovery.v1` format (domain-bound 64-hex opaque fingerprints keyed to the exact `journeyReceipt` and `ledgerSha256`). It accepts only `scope: "publisher-testnet"` reports with `mode: "supplied-origin"`, matching `candidateSha256`, `publisher`, `installationSha256`, `ledgerSha256`, zero off-ledger responses, no tokens/bearers/emails, valid `#12` `trace` seals on all five events, distinct session/attempt/proof/browser/trace IDs, and both HTTP 401 link-revoked denials. Original `#12` event `trace` digests are preserved verbatim.

```sh
node tests/provider-link-reconcile.mjs
node tests/provider-link-reconcile.mjs --provider-link <path/to/verifier/provider-link.mjs> --isolated <path/to/docs/evidence/provider-link-hosted.json>
```

Using disposable synthetic inputs (no new live sign-in or hosted credit), the same five sealed events passed both `#12`'s `checkProviderLinkReport` and `#27`'s `checkProviderRecovery` via `projectProviderLinkReport`. Both the synthetic isolated fixture and `#12`'s `4e5455e2` `docs/evidence/provider-link-hosted.json` were refused **8/8** times (directly, via projection, after relabeling `scope`, and after relabeling `scope`/`mode`/`ledger` without matching event ledger headers), alongside **28/28** negative mutations. `.github/acceptance.test.mjs` passed 13/13.

### Independent browser sessions

Use a fresh browser context and unique opaque session digest for each action and each readback across the entire review. A complete 37-journey review needs 74 distinct contexts. The verifier checks for reuse among otherwise valid observations after checking each trace. It marks every affected journey incomplete and withholds its receipts and successful steps. This keeps the result independent of submission order. Unique digests alone cannot prove clean storage. The reviewer must check the actual context creation records.

The synthetic replay refused 67 altered submissions, including eight paired cases with independently pinned traces. Each member passed alone. A shared context between two actions, two readbacks or either action and the other readback invalidated both members in both submission orders. An unrelated third observation retained credit. This adds no live coverage.

### Editable enrollment observations for J-30

[The account transform](../../build/dispatch-model/bootstrap/account-observation.mjs) takes #8's 66341217 editor. It adds **Enrollment account reads (2–4)** to the graphical editor. Chromium 156.0.8078.79 previewed three reads. The compiler permits two, three or four authenticated account reads. The default keeps the original two. The browser records the configured count alongside the identity digest. A different count invalidates the marker. Each observation still checks the active key, owner, handle and revocation status. The handle claim check stays between the first and subsequent account reads. The final identity query remains mandatory.

[The replay](../../build/dispatch-model/tests/account-readback.mjs) reads the actual configuration from the emitted page and executes the emitted account functions with a disposable transport. J-30 and J-31 passed with consistent responses on all four images. Each run stopped on 34 adverse cases and on a separate attempt to lower the count via session storage.

| Image | Bytes | Authenticated account reads | Key changes only on the third read |
| --- | ---: | ---: | --- |
| [Editor b4a459dd](account-observation.json) | 8,355,682 | 2 | Completed before the change |
| [Edited b8f0e871](account-observation-native.json) | 8,355,682 | 3 | Detected and refused |
| [With #45 d30317a8](account-inventory.json) | 8,385,166 | 2 | Completed before the change |
| [With #45 edited ea56640a](account-inventory-native.json) | 8,385,166 | 3 | Detected and refused |

The third-read scenario changes only the transport response. The editor and child have identical journey definitions. The read count changes the result without changing the observation code. This exercises one decision in the recordAccountAction group. The surrounding account, publication and handoff logic remains in the runtime inventory. These disconnected checks confer no new hosted coverage.

From build/dispatch-model, set ADMISSION to the absolute build/dispatch-model directory of #8 at 165c9ef after generating draft-signing.json. Set CHROMIUM to the browser executable.

```sh
node --max-old-space-size=2400 bootstrap/account-observation.mjs "$ADMISSION/build/draft-signing.json"
node --max-old-space-size=2400 tests/account-observation-browser.mjs --testnet-console
node --max-old-space-size=2400 "$ADMISSION/bootstrap/staging-inventory.mjs" --bundle build/account-observation.json --out build/account-inventory.json
for engine in native portable
do
  node --max-old-space-size=2400 tests/account-observation.mjs --$engine
  node --max-old-space-size=2400 tests/account-observation.mjs --inventory --$engine
done
for image in account-observation account-inventory
do
  cmp "build/$image-native.json" "build/$image-portable.json"
  for file in "$image" "$image-native"
  do
    node tests/account-readback.mjs "build/$file.json" "build/$file-report.json"
    node --expose-gc tests/stage.mjs --bundle "build/$file.json"
  done
done
```

Native and portable compilers generated identical children for each editor. Both rejected nine invalid edits and accepted both bounds on each build. Each of the four images passed 86 independent checks per engine. The integrated editor and child each leave 3,442 bytes below the workspace limit.

### Browser evidence capture (J-30)

[The capture helper](../../build/dispatch-model/verifier/browser-capture.mjs) and [J-30 capture runner](../../build/dispatch-model/tests/j30-browser-capture.mjs) produce private canonical records directly consumable by `verifier/hosted-browser.mjs` and `tests/browser-hosted.mjs` from real browser actions without request interception. Every file is written outside the checkout with mode `0600`, canonical JSON with no trailing newline, and redaction guards that reject raw handles, public keys, credentials, tokens, and local paths. Uncaptured journeys remain absent and incomplete (`releaseReady: false`).

```sh
# Standalone self-test on the local contributor bundle (fixture ledger)
node tests/j30-browser-capture.mjs --self-test

# Hosted capture (requires an operator-verified installation receipt with slotSha256)
node tests/j30-browser-capture.mjs --origin https://<testnet-origin> \
  --installation <verified.json> --bundle <bundle.json> --out <private-dir> \
  [--member-profile <empty-dir-outside-checkout>]
```

- **Self-test (fixture ledger, `Chromium 151.0.7922.34`)**: captured `J-30-guided-onboarding-account-creation` (`6/6` graph steps, `8` action / `4` readback `x-prism-ledger` headers, `1` worker restart between separate clean contexts, retained `--member-profile`, zero leaked secrets/paths), verified through `reviewHostedBrowser` (`1` observed, `36` incomplete, `releaseReady: false`), and refused `22` negative cases (missing `slotSha256`, output dir inside checkout, root and nested `..member` paths, in-tree `..member` member profile, external symlinks resolving into the checkout, non-HTTPS origin without `--isolated-rehearsal`, each of the `6` missing graph steps, off-ledger response header, fail-fast live ledger switch, reused `session.id`/`readback.id`, `clean: false`, swapped trace, altered `postcondition`/`expectedOutcome`, and cross-journey session collision). Both `checkPrivateDir` and `checkMemberProfilePath` require `(rel === '..' || rel.startsWith('..' + path.sep)) && !path.isAbsolute(rel)` (with `checkPrivateDir` checking `path.resolve(dir)` before creating directories and `fs.realpathSync(dir)` afterward).
- **Isolated rehearsal on `#35` packaged `f200541f`** (`SHA256SUMS` `6d4f63efd243b6b1d592ae5d4107a4a3c0d1c74b9b9a5ee155d02e8ba35bfd99`, loopback HTTP relay, `Chromium 151.0.7922.34`, no hosted credit claimed): `2` slot opens, `1` full slot restart across the two clean contexts, `1` SQLite write, `12` observed worker `x-prism-ledger` headers (`8` action + `4` readback), `0` escaped public reads, retained `--member-profile`. Running unmodified `tests/browser-hosted.mjs` against the captured private directory exited `1` as expected with `observed: ["J-30-guided-onboarding-account-creation"]`, `incomplete: 36`, `releaseReady: false`, and `bundleSha256: f200541f6506ee6ee498f0af9d3e78f1ddbe520646674adc326b71ac68a1a63e`.

### J-29 independent successor comparison

`reviewHostedBrowser` accepts an optional independently replayed `successorBytes` `Buffer` (via the 4th positional argument or `PRISM_SUCCESSOR_BUNDLE` in `tests/browser-hosted.mjs`, verified strictly outside the submitted evidence directory). When provided, both the `#38` `inventory()` check and J-29's `facts.rebuilt` digest are compared against `sha(successorBytes)` — never against the browser's own claim — while `subject.imageSha256` and `report.bundleSha256` stay bound to the verified installation for `#34`. When omitted, both comparisons default to the installed image digest.

Verified with synthetic controls against `#35` `f200541f` and `#38` `stable-release.mjs` (no hosted credit claimed): `tests/browser-hosted-review.mjs` passed with `stagedParts: 395`, `successorParts: 395`, `refused: 73` (`providerChanges: 24`, `successorRefused: 6`: installed digest claimed as rebuilt, browser-claimed digest, dropped receipt, installation receipts paired with successor, omitted `successorBytes`, and substituted `installation.imageSha256`). `tests/browser-hosted.mjs` refused a successor located inside the evidence directory and, with the external successor via the 4th argument, reported `observed: ["J-29-zero-host-web-agent-release-handoff"]`, `incomplete: 36`, `releaseReady: false`, and retained `bundleSha256: f200541f...`.

#### Source gaps flagged in `#10` (`enrollment-hosted.mjs` / `enrollment-journey.mjs`)

1. `verifiedInstallation()` drops `slotSha256`, which `#27` requires in `subject.slotSha256`.
2. Four-part Chromium engine version (`Chromium X.Y.Z.W`) is not recorded.
3. `x-prism-ledger` headers are counted globally (`responsesChecked` / `responsesOffLedger`) instead of recorded per clean session (`session.ledgerHeaders` / `readback.ledgerHeaders`).
4. Per-step DOM control interactions (`home-start-onboarding-btn`, `onb-handle-input`, `onb-check-handle-btn`, `onb-create-account-btn`) and browser GraphQL observations (`registerUserAccount`, `whoAmI`) are not recorded with step evidence digests (`#10` queries `userAccount` directly rather than capturing browser `whoAmI`).
5. `#10`'s persistent-profile reopen proves member key survival for the `#10` → `#46` handoff (shared profile on disk), whereas `#27` requires a separate clean readback context (`readback.clean === true`, distinct `readback.id`); `tests/j30-browser-capture.mjs` composes both cleanly (`--member-profile` retained for `#10` → `#46`, brand-new empty context for `#27` readback).

### Model-driven measurements on the lexical editor

The [measurement model](../../build/dispatch-model/models/browser-measurements.json)
selects 21 named browser readers and their projections. The controller
retains the closed request, DOM and storage operations. Projection paths
walk own properties only. The model provides no executable text, URLs or
selectors. The initial bootstrap includes the model in the UI, and the
separate installer exercises it on #8's 4931d293 image.

Set LEXICAL to the absolute path of that image in build/dispatch-model.

```sh
export CHROMIUM=/usr/bin/chromium
node tests/measurement-browser.mjs "$LEXICAL" build/measurement-parent.json
node bootstrap/browser-measurements.mjs "$LEXICAL"
node tests/measurement-browser.mjs build/measurements.json build/measurement-child.json
node tests/measurement-review.mjs
cmp build/measurement-comparison.json ../../docs/evidence/measurement-comparison.json
```

The [comparison](measurement-comparison.json) requires deep equality of
all 26 ordered results including descriptions, measured values and failures.
Both Chromium runs passed 25 and failed the unauthenticated cross-OS
identity check. Six negative controls cover missing and inherited readers,
an unknown projection, absent evidence and a threshold raised from eight
to nine. The full 37-journey capture and identity verification remain open.
The 8,361,790-byte child adds 7,835 bytes and would exceed the estimated
pair of evidence documents by 2,304 bytes. This comparison changes no
release pin or callback classification.

### Replay the captured outcome and the underlying step

Repeat browser-hosted-review and the J-30 browser self-test above.
Both session traces must carry the matching positive outcome.
J-14 requires verified identity, the principal invariant and a remote
user prism URI in signedPeer. J-30 requires a subject digest, handle
claim, HANDLE_ALREADY_CLAIMED on duplicate registration and denial of
the duplicate key. J-31 requires published, ownerMatches, snapshotMatches
and anonymousStatus 403, matching the private profile diagnostic.

Each step now opens its canonical prism.browser.step-evidence.v1 record
by digest and checks the journey, original session, control and event
or operation metadata. The disconnected review rejects 102 controls
including 11 outcome contradictions and 18 missing or substituted step
records with rehashed parents. The Chromium J-30 fixture still reopens
after one worker restart, verifies six steps and rejects 25 controls.
The other 36 journeys stay incomplete on that single capture.

### Step kinds on the emitted distribution

The replay now looks up exact IDs and element types in the parsed HTML.
Anchors require activation. A visible div or nav requires a render
observation. Non-element steps use artifact bytes, fragments, request
paths or protocol operations from the journey. Model reads must match
the digest of the emitted asset. Pass bundleBytes to createSessionRecorder
and use observeView(page,origin,control) for render and fragment checks.

Run `CHROMIUM=/usr/bin/chromium node tests/browser-step-capture.mjs`
with build/handoff-files-child.json. The isolated page covers seven steps
including an anchor, a rendered nav, a fragment, a model read, both
hyphenated J-23 URLs and a specific MCP method. A hidden container,
another fragment and an uncalled MCP tool stay unobserved. The full
synthetic review now rejects 136 cases. The independent J-30 fixture
still captures six steps after restart with 25 refusals.

### J-28 multi-account capture

Attach the recorder before navigation. Activate `acct-oidc-link-btn`
on `#account`. On the authorization page wait for the account options,
then call `await rec.observeView(page,origin,'/oauth/authorize#ksel')`
before leaving that page. The recorder checks the visible selector on
the current successful authorization document.

For each account, capture a successful `who_am_i` and an
`execute_graphql` call with `query { prismSummaries }` over the same
bearer. The recorder pairs responses in memory and compares the rows to
the pinned snapshot. Flush before sealing. The intercepted Chromium
test above covers these steps. Live evidence for both distinct linked
accounts remains a separate part of the review.

### Verified hosted origin

For hosted J-30 use the verified installation returned by #35's
verifyModeledInstallation. The supplied origin must match its isolated
HTTPS origin exactly, before any browser launch or profile creation.
The HTTP rehearsal flag is limited to loopback. The verified origin is
bound into the subject, index and traces. An old installation without a
verified origin remains usable for historical offline review only.

With tests/browser-hosted.mjs supply PRISM_TESTNET_MODEL and
PRISM_TESTNET_IMAGE as paths outside the evidence folder, together with
independently reviewed PRISM_MODEL_PIN, PRISM_IMAGE_PIN and
PRISM_REQUEST_PIN. Keep PRISM_RECEIPT_PIN and PRISM_BROWSER_REVIEW_PIN
independent of the capture. Leaving all five modeled inputs absent selects
the original path. Partial configuration fails closed.

Run `node tests/browser-installation.mjs "$BRIDGE_MODEL"` with #35's
review-v2 and historical inputs, then rerun the J-30 self-test. Both
fixture receipt paths preserve 37 incomplete rows for empty evidence.
J-30 captured six steps and rejected 27 cases including missing and
mismatched hosted origins.

### Enrolled holder replay on the isolated peer package

Set BROWSER to this absolute model directory. In #35 at 1c7f643 with
the peer-v2 package, run

```sh
CHROMIUM=/usr/bin/chromium node tests/slot-peer.mjs build/peer-v2 --browser --capture "$BROWSER"
```

Two clean Chromium processes observed three control activations each
and the same verified peer result, across two cold worker connections.
Replaying the redacted records in memory accepted J-14 alone. Missing
peer, local peer, a failed principal invariant and a failed verdict each
stayed incomplete under rehashed traces. The slot recorded one local
enrollment. The total header count can vary with browser startup requests.
This fixture uses b8160a92. It cannot fill the anonymous J-14 refusal on
b0e2a65d or supply a publisher receipt.

### Durable graph handoff review

For J-26, save a private draft against the reviewed source's
`parentRevision`. Record this value as `initial`. After an independent
graph change is promoted, record the current workspace revision as
`parent`. Supply the intervening rows from the authenticated proposal
queue in `promotions`, oldest first. Keep just `status`, `expectedRevision`,
`candidateRevision` and the complete public `operations` array per row.
The verifier recomputes each revision from its predecessor and operations
and requires a continuous chain to the head used by the rebased draft.
The queue read and its replay remain bound to the reviewed installation
and independent browser review pin.

Store only SHA-256 digests of the draft and queued proposal receipt IDs in
`draftReceiptSha256` and `queuedReceiptSha256`. The two digests must
differ. Include the four ordered graph readback steps from the SCM
diagnostic in `checks`. They cover private durable storage, rebase,
matching operations in the queue and absence after dismissal.

For the isolated replay I used the first two graph promotions in
`tests/work-queue-review.mjs` with the SQLite adapter and disposable
signers on f200541f. Both engines reproduced daafc388 → f0e91fb7 →
23638d98 and accepted the one- and two-promotion paths. Removing or
reordering a link, changing the operations, or using a pending proposal
failed. The disconnected browser suite rejected 409 altered inputs
across all journeys. These checks do not establish hosted coverage.

### Operator patch check

The historical `#semverIsPatch` step uses the exact installed translator.
On images with a release selection model, capture records the actual
`versionAllows` operation and the operator's version comparison fields.
The helper must accept a greater patch and reject minor, major, unchanged
and malformed versions. A helper from another image cannot supply the step.

```sh
CHROMIUM=/usr/bin/chromium node tests/patch-step-capture.mjs "$LEGACY_IMAGE" "$MODELED_IMAGE"
```

Chromium captured each matching response and refused both substitutions
on 2b032237 and 3ebc4732. This test checks asset capture only.

### J-24 candidate preview, promotion and causal readback

[`tests/slot-preview.mjs`](../../build/dispatch-model/tests/slot-preview.mjs)
exports `captureJ24`, `slotPreview`, `resolveTargetOrigin`, `promotionLink`,
and `readStableSnapshot` for the combined capture (with optional
`preview: true` in `tests/peer-replay.mjs`) and runs standalone against
`main`'s on-demand `dd10b701` installation (`--model-governance` enabled on
`publisher/materialized.mjs` so valid `GET /?candidate=<80-hex>` previews reach
the kernel while invalid shapes fail closed) and `#17`'s `runHostedLifecycle`.

Before any network I/O (`readStable()` or browser launch), `resolveTargetOrigin`
binds the HTTPS target strictly to `installation.origin` (refusing mismatched
hosts and `https://prism.uor.foundation`); on-demand loopback requires an
explicit exact `http://127.0.0.1:<port>` `loopback` option while keeping the
read-only stable comparison separate. During the clean readback session,
`promotionLink()` validates the promoted queue row's `expectedRevision`,
`candidateRevision`, and `operations` against the proposal and returns the exact
four-field `reviewDraftRebase`-verified link (invoking optional `onPromotion`
and returning `promotion` from `captureJ24`) so J-26 can share the promotion
without exposing private identifiers or promoting twice.

`verifier/browser-capture.mjs` now matches step `'/?candidate=preview'` only on
a real `200` response for a single 80-hex `?candidate=` query carrying matching
`x-uor-candidate-uuid`, 64-hex `x-uor-candidate-revision`, and `x-prism-ledger`
(rejecting literal `400` `/?candidate=preview` requests).

Verified locally on a disposable `dd10b701` on-demand installation (`origin/main`
`f4cc79d` and `ff61172`, `Chromium`, no hosted credit claimed):
- `node tests/slot-preview.mjs --self-test`: `7` preflight origin refusals
  (`readStable` never reached), `2` allowed cases, and `4` promotion-link
  refusals passed.
- `withApprovedMember`: `Resumed approval 6 checked`, `64` enrollment responses,
  `3` restarts, `12` member transition responses, `0` off-ledger.
- `#17` `runHostedLifecycle`: `202` ledger-checked responses, redacted leak
  check passed.
- J-24 (`captureJ24`): contributor submitted a disposable Studio proposal;
  distinct steward-approved maintainer verified negative preview probes
  (`[503, 404, 503]`), loaded `/?candidate=<uuid>#scm` (`200`,
  `private, no-store`, exact headers and preview JSON), approved and promoted
  via `#scm-sign-top-btn` (`submitReleaseSignature`, `preparePromotionStatement`,
  `waitForCausalWrite` backed by `deployApprovedRelease` digests), observed
  post-promotion preview `404`, restarted the slot, confirmed causal readback
  matched in a fresh readback session (`causalReadMatched: true`, 4-field
  `promotion` link passed `reviewDraftRebase`), and verified read-only
  `https://prism.uor.foundation` (`1.51.0`) unchanged before/after
  (`stableChanged: false`).
- `reviewHostedBrowser`: `observed: ["J-24-race-free-causal-consistency-and-preview"]`,
  `incompleteCount: 36`, `tamperedRefused: 6`, `releaseReady: false`.
- `tests/browser-step-capture.mjs` and `.github/acceptance.test.mjs` (13/13)
  passed.

### J-32 provider linking and independent recovery

Use the [provider runner](../../build/dispatch-model/tests/provider-link-hosted.mjs)
on the same verified installation as the other journeys. The optional
`--browser-evidence` mode collects the six browser steps and five recovery
events in one run. It requires the complete #35 verified result with its
HTTPS origin, slot digest and ledger, plus the corresponding image. The
runner compares the origin and image before contacting the worker.

Run these commands from `build/dispatch-model`. Keep the state, proof
files and report in a private directory outside the checkout. The [provider
instructions](provider-link.md#live-j-32-run-and-hosted-runner) describe the Google client
and how the nonce binds the initial proof to the account.

```sh
node tests/provider-link-hosted.mjs --prepare "$PRIVATE/state.json" --image "$IMAGE"
# Obtain two distinct Google proofs as described in provider-link.md.
node tests/provider-link-hosted.mjs --origin "$ORIGIN" --installation "$VERIFIED" \
  --image "$IMAGE" --state "$PRIVATE/state.json" \
  --link-token "$PRIVATE/link.jwt" --fresh-token "$PRIVATE/fresh.jwt" \
  --write "$PRIVATE/provider.json" --browser-evidence "$PRIVATE/j32"
```

Use a fresh output directory. The first browser saves an unverified
contact through onboarding and links the verified identity through
Account. The second browser recovers and unlinks the identity. The
initial session and a fresh proof in a third browser must both receive
401. The runner checks all three contexts, replays the observation in
memory and emits a review index with a `providerReview` digest. Include
that row and its referenced records in the independent review for the
same subject. Keep the review pin separate from the evidence directory.

For a disconnected check, set `BRIDGE` to the #8 dispatch-model directory
and select an [isolated image](https://github.com/afflom/prism-console/blob/138eee5d34bb1fbef813cb0fdcef450b681f479e/docs/evidence/isolated-identity.md).
Set `CHROMIUM` to the local browser executable as needed.

```sh
node tests/provider-link-reconcile.mjs --provider-link verifier/provider-link.mjs \
  --browser-image "$BRIDGE/build/isolated-handle.json"
PRISM_DISPOSABLE_IMAGE_SHA256=9de86d5cdcd97990484b010545d31aa02bd75be8677eb9974561fb69f0768b27 \
  node tests/provider-contact-demand.mjs "$BRIDGE"
```

The first test uses intercepted Chromium requests and synthetic recovery
events. The second uses the actual onboarding UI and a temporary ledger,
ending after the unverified contact. Neither run establishes a live sign-in.

### J-29 private draft readback in Chromium

The graph calls the read step `workspaceDraftArtifact`. The current SCM
uses the installed handoff model's `prism_workspace_draft(get_artifact)`
operation. The recorder matches each pinned response to the private
manifest from `workspaceDrafts` in the same session. It checks the receipt,
position, private storage flags, lengths, part digests and reconstructed
file digests. The step reports counts and digests. A later queue refresh
after submission may omit the dismissed draft, so J-29 keeps the queue
response used for the read. J-26 still observes its own refresh.

From `build/dispatch-model`, run the first command after the contributor
build. For the second, set `BRIDGE` to the absolute `build/dispatch-model`
directory on the runtime branch with the [isolated handle image](isolated-identity.md)
built there. Set `CHROMIUM` if needed.

```sh
node tests/browser-handoff-read.mjs
PRISM_DISPOSABLE_IMAGE_SHA256=9de86d5cdcd97990484b010545d31aa02bd75be8677eb9974561fb69f0768b27 \
  node tests/handoff-demand.mjs "$BRIDGE"
```

The disconnected checks reject 24 altered inputs and use intercepted
Chromium requests to exercise dismissal, incomplete reads and damaged
bytes. The disposable run uses a new member and steward approval, saves
a title edit through the graphical compiler, restarts the worker and
checks that SCM reproduces the previewed bundle and kernel. This covers
the first four steps only. The web agent upload, independent successor
comparison, complete staging inventory and graph submission still need
to be demonstrated together on the release candidate.

### J-33 and J-29 on one disposable member profile

Set BRIDGE to the absolute build/dispatch-model path of the
[on-demand bridge](https://github.com/afflom/prism-console/blob/a4bbd94ee729f8ff85504f337b38eb7958b85ad4/docs/evidence/isolated-identity.md)
after building the address derivative there. Run from this branch's
build/dispatch-model with Node 24 and Chromium.

```sh
export PRISM_DISPOSABLE_IMAGE_SHA256=f440024de065d4c773976c57ec93d99ff8003e053c5681081b61035b6ca86dd2
node tests/member-handoff-demand.mjs "$BRIDGE"
```

The runner enrolls one member and obtains a disposable steward approval.
J-33 requires an empty initial queue. It leaves the owner's private
briefing draft in place after revocation. The SDK identifies the owner
by hashing the encoded public key, while enrollment hashes decoded key
bytes. The driver compares both against the same retained public key.

After a restart the member previews a compiler edit, saves it and
reopens its specific SCM card across another restart. The four J-29
steps check upload, save, list and artifact reproduction. Both drivers
reopen the same profile for a fresh account and role read. The runner
rejects changes to the image, either ledger, account, key or role,
empty response counts and an off-ledger read at each checkpoint.

The local rehearsal does not cover web-agent upload, reviewed successor
comparison, whole-release staging or submission. Its summary cannot
satisfy the publisher journey gate.

On f440024d the combined run checked 93 SDK responses and 73 SCM
responses on one ledger. It reproduced five files from 25 parts.
Each subsequent profile read checked six responses and rejected nine
altered observations. The separate SCM-only control checked 74 responses.

### J-29 from a delegated contributor to a maintainer in SCM

Use the same BRIDGE and isolated address image as the combined runner
above. Run from the browser journey branch in `build/dispatch-model` with
the locked dependencies installed in that directory. The SDK child runs
with restricted file access.

```sh
export PRISM_DISPOSABLE_IMAGE_SHA256=f440024de065d4c773976c57ec93d99ff8003e053c5681081b61035b6ca86dd2
node tests/agent-handoff-demand.mjs "$BRIDGE"
```

A disposable steward approves a newly enrolled maintainer. The maintainer
registers an SDK contributor in Chromium. After restart the contributor
checks its identity, calls `prism_compile` with a title edit and requests
the private handoff plan. The agent checks the requested operations, file
list, manifest and part bytes before sending any write. It fills the
manifest with the returned receipt IDs, then saves it. The maintainer
revokes the grant. A repeat save after restart must fail with HTTP 401.

The test shares the temporary profile's workspace encryption key in
memory with the SDK child. The child uses its own signing key. This test
only runs on loopback with a fresh profile. It does not demonstrate how
an external agent would obtain scoped draft access in production. Do
not give a production workspace key to an agent.

In a new Chromium session the maintainer selects the specific SCM draft.
The session must contain no browser upload or save. The readback checks
the private manifest and every pinned part, then compares the reproduced
bundle and kernel identifiers against the agent's plan. A fresh session
checks the maintainer's identity, role and ledger once more.

On f440024d the SDK checked 32 ledger responses and saved 25 parts
plus one manifest for five files. Twelve altered plans failed before any
writes. The browser verified 36 ledger responses during readback and
six more during the identity check. The separate J-33 and browser-upload
control also passed with 93 SDK responses, 74 browser responses and two
six-response identity checks. These counts describe individual runs.
The independent release comparison, complete staging and submission on
the proposed build remain open.

### Independent J-29 successor and receiver readback

The delegated upload runner now projects the `setTitle` edit “SCM Δ”
from the verified installation before the SDK requests a build. The
reviewer uses the title projection from the handoff verifier and rebuilds
the component independently. The SDK must return the same distribution
byte for byte. The plan must match the review subject, checkpoint,
binding and five file digests before the first upload. Chromium receives
the draft through SCM after revocation and restart. Its rendered review
must identify the same bundle, kernel and review subject.

Use the same isolated address image as above. BRIDGE is the absolute
build/dispatch-model directory from c88a17b9. EVIDENCE and STABLE point
to the corresponding directories from 1870776f and afb65a09. The first
command runs through browser readback. The second repeats it on a fresh
installation and checks the entire successor in the archived receiver.

```sh
export PRISM_DISPOSABLE_IMAGE_SHA256=f440024de065d4c773976c57ec93d99ff8003e053c5681081b61035b6ca86dd2
node tests/agent-handoff-demand.mjs "$BRIDGE"
node tests/agent-handoff-demand.mjs "$BRIDGE" "$EVIDENCE" "$STABLE"
```

The second command passes only the reconstructed distribution and its
SHA-256 to the existing parent readback test. It deletes the temporary
copy on exit. The evidence checkout retains its usual measurement
report in build/parent-staging-19de67d1.json.

| Observation | Value |
| --- | --- |
| Installation | f440024d |
| Rebuilt SHA-256 | `19de67d14200c298ac8d77fe1b8dd3348a87c34e83cee2b1a84c189984031fd1` |
| Review subject | `blake3:d4a4fdec59c09afd65db436286223fdc7ecc0793a1165efd5b973b7fd6d01614` |
| Bytes and served assets | 8,363,939 bytes and 42 assets |
| Rejected changes | 10 successor substitutions and 12 altered upload plans |

This run checked 33 SDK responses, 36 browser responses and six more
on the resumed account. The [receipt comparison](agent-successor-staging.json)
used the archived 1.51.0 receiver with an isolated ledger and a disposable
signer to check the 1.52.0 assembly. Of 398
positions (176 asset parts, 221 distribution parts and the head),
395 verified. Position 98 lacked an admissible runtime declaration,
175 lacked a verified standards witness and 176 lacked a verified
capability transcript. The reader returned no inventory digest and
exited with status 1. The queue stayed unchanged. The result covers
only this isolated edit and supplies no hosted approval or submission.

### J-29 delegated runtime policy edit

The `--peer-freshness` case changes the lifetime of signed identity
observations from 30 seconds to 15. The contributor uses the MCP SDK
to submit `setPeerFreshness` to the workspace compiler. An independent
reader takes the model from the pinned installation and computes the
expected source, browser and worker policies, manifests, service worker
and review subject. This edit changes seven assets and leaves the
kernel bytes intact. The SDK result must match the complete expected
distribution before the first private SCM write.

Use the `build/dispatch-model` directories at `859151e7` for BRIDGE,
`bb2b7424` for EVIDENCE and `afb65a09` for STABLE. Build the isolated
handoff image as described in BRIDGE's `docs/evidence/isolated-identity.md`.
The first command also uses the earlier address image to check that
the original title projection still matches. Run the commands from
this branch's `build/dispatch-model` with dependencies installed in
that directory and Chromium available.

```sh
node tests/agent-successor.mjs "$BRIDGE/build/isolated-address.json" "$BRIDGE/build/isolated-handoff.json"
export PRISM_DISPOSABLE_IMAGE_SHA256=7aed16fbc0b612dfc280ce97622bcde83b25beca3faad01ebc23d7e727593c6d
node tests/agent-handoff-demand.mjs --peer-freshness "$BRIDGE" "$EVIDENCE" "$STABLE"
```

The independent test reproduced both the title distribution and
the policy distribution. It refused a stale source, a repeated edit and
four missing or duplicated policy projections. The policy distribution
matches the native and portable rebuilds on the isolated installation.
Its SHA-256 is `26ae3dc29c775da88b7e7ed1fde2daeacda86c63a9a4c84d25688c66565b3a2c`
and its review subject is
`blake3:26be1c3cf7deb9be59bac9f08e724b34bb8b5bfaedfe518cea1e66b483c1ef96`.

The delegated SDK reproduced all 8,325,860 bytes, rejected 13 altered
successors and 12 altered upload plans and saved 25 parts plus the
private draft header. After revocation and restart the same client
received HTTP 401 when it retried the write. The retained maintainer
profile recovered the five files in SCM, reproduced the review subject
and retained its role. The run checked 33 agent responses, 36 browser
responses and six responses on the resumed maintainer session.

The [archived receiver](agent-peer-staging.json) verified 394 of 397
positions. It refused the runtime declaration at 98, standards witness
at 175 and capability transcript at 176. The second command above
therefore exited with status 1 and no inventory digest. Omitting
EVIDENCE and STABLE stops after private readback. The disposable
ledger and test keys were removed. This exercise covers a private
draft only. The hosted journey and actual submission remain open.

### J-29 delegated directory switches

Build the combined editor and isolated OAuth installation as described
in #8 at dc3db37, in docs/evidence/isolated-identity.md. Set BRIDGE,
EVIDENCE and STABLE to the build/dispatch-model directories of that
checkout, #34 at bf68148 and #38 at feec77ba respectively.

```sh
export PRISM_DISPOSABLE_IMAGE_SHA256=ad5d42da0af0023104c988e5ae0f1c3a6fc1f2835ff94f5d3fcee07971a1cd1c
node tests/agent-directory.mjs "$BRIDGE/build/isolated-editor.json"
node tests/agent-handoff-demand.mjs --directory-controls "$BRIDGE" "$EVIDENCE" "$STABLE"
```

The contributor turns off wildcard stream grants and legacy claims
in one checkpoint. The independent projection changes six assets and
preserves both the browser controller and Wasm. The native compiler,
portable compiler and delegated SDK returned the same 8,348,108 bytes
with SHA-256 `412432c3e1fd3b07bf1ab7ff81c8d7b199eb53ffa3bca7943809defd0c5e13c2`.
The first SDK run ended without a compiler response. The repeat used
the generation journey's ten-minute deadline for prism_compile only.
The comparison rejected 15 substitutions including reversal and
omission of edits. Twelve altered upload plans failed before the agent
saved 25 parts and the draft header on the disposable ledger.

The agent checked 33 responses and received HTTP 401 on retry after
revocation and restart. The maintainer recovered five files and 25
parts from SCM with 37 ledger responses and six more session checks.
There were no off-ledger calls or publisher writes.

The [archived receiver](agent-directory-staging.json) verified 394
of 397 positions. The runtime declaration at 98, standards witness at
175 and capability transcript at 176 failed. The command exited 1
with the queue unchanged and no submission or inventory digest.

### J-33 stale assistant list in two Chromium tabs

Use BRIDGE from #8 at e63c355 and build the isolated transaction
editor and issuer registration installations from its isolated
identity instructions. With Chromium and Node 22 available, run

```sh
PRISM_DISPOSABLE_IMAGE_SHA256=ad5d42da0af0023104c988e5ae0f1c3a6fc1f2835ff94f5d3fcee07971a1cd1c \
 node tests/stale-registration.mjs "$BRIDGE" --original
PRISM_DISPOSABLE_IMAGE_SHA256=2faa484a3e616e00663b091d00703b9699f6c54285b4ad62c8771f8632c1d520 \
 node tests/stale-registration.mjs "$BRIDGE"
```

Two tabs sharing an enrolled profile filled the onboarding registration
form while the account had no assistants. The first registered tabalpha.
The second still showed the old list when it registered tabbeta.
A separate signed client made five roster reads in each run. On
ad5d42da only tabbeta survived. On 2faa484a both aliases and both
public keys matched after closing Chromium, restarting the workspace
and reopening the profile. The independent reads matched the disposable
ledger. These sequential clicks exercise stale page state and do not
test writes concurrent with the commit. Live J-33 evidence remains open.

### Retained member and independent identity authorities

With BRIDGE pointing to the dispatch model at #8 commit 39f546c, use
the isolated browser-checks package and a new disposable ledger per run.

```sh
export PRISM_DISPOSABLE_IMAGE_SHA256=63210fd15e75860c1b3439d6b317f3e6baca447b6e789ad8c2887fa1545a7b49
node tests/retained-identity.mjs "$BRIDGE" --browser-checks
node tests/stale-registration.mjs "$BRIDGE" --browser-checks
```

The enrollment run used 63 responses and three restarts. The retained
Chromium profile kept its own key. After each subsequent cold start
the profile control checked the same subject. Valid responses used all
four observations in order. Revocation and a bad signature each stopped
after three, with no signed peer or principal match. A final clean run
verified again. Independent replay accepted J-14 twice, rejected four
altered captures and left 36 journeys incomplete. The registration image
2faa484a3e616e00663b091d00703b9699f6c54285b4ad62c8771f8632c1d520
gave the same J-14 results without the flag. The separate two-tab run on
63210fd1 retained both aliases through five reads after restart.

On the same package, repeat the delegated directory controls with
`node tests/agent-handoff-demand.mjs --directory-controls "$BRIDGE" "$RELEASE" "$STABLE"`.
Independent reconstruction matched the SDK's 8,354,314 bytes and rejected
15 changes. Five files and 25 parts survived private readback. The
[archived receiver](agent-browser-staging.json) verified 394 of 397
posts and refused runtime, standards and capability evidence at positions
98, 175 and 176. No proposal was submitted. These disposable runs do
not establish hosted acceptance.

### All public probes with the retained member

Use the [client-bound isolated build](https://github.com/afflom/prism-console/blob/810c811/docs/evidence/isolated-identity.md) from #8
at 810c811. The retained-profile control uses that branch's BRIDGE
directory and the SHA-256 of its disposable image.

```sh
export PRISM_DISPOSABLE_IMAGE_SHA256=f1095ed2cb20b8abfb2ff5639e04a0f4ab3cf7648b831dc36e190f77e8eac7c1
node tests/retained-identity.mjs "$BRIDGE" --browser-checks --all-probes
```

The enrollment run made 63 responses across three restarts with no
off-ledger responses. All 26 public probes passed in order, including
J-14's four authority reads and J-23's metadata check. The earlier
63210fd1 image failed J-23 because the client ID still named production.
The disposable driver checks the bound origin and verifies the remainder
against the production inventory digest. It does not seal these results
as production observations or count them as all 37 journeys.

## J-32 on a temporary HTTPS installation

From `build/dispatch-model`, use Node 24, OpenSSL, Playwright and Chromium.
Use [the bound replay build](reviewed-origin.md) as
`build/replay-bound/visible.json` (dd10b701). Set `CHROMIUM` to the local
browser if necessary. The Google client must already be registered in
that image. The client ID below is public. Keep secrets and proofs private.

```sh
node tests/provider-demand.mjs --smoke
node tests/provider-demand.mjs --serve "$GOOGLE_CLIENT_ID"
```

The first command needs no Google account and cleans up automatically.
The second starts a new installation, requires the specified client, and
prints five arguments only after the smoke check. Leave it running.
In a second terminal on the same machine follow the [provider
instructions](provider-link.md#live-j-32-run-and-hosted-runner) using
`IMAGE=build/replay-bound/visible.json`. For the two-proof run use the
printed arguments in place of `--origin`, `--installation` and `--image`
in the browser evidence command above. Keep the state, proofs and
review outside the checkout. Press Enter in the first terminal to close
the listener, retire the ledger and erase temporary files. A fresh run
needs a new state and matching proofs.

The listener binds only to 127.0.0.1. Chromium maps bridge.test to that
port and pins the temporary certificate key. The Node MCP client uses
the same host and trusts that certificate for this connection only.
No hosts file, system trust, public service or Google redirect changes
are needed. Google verification still needs the worker's normal outbound
network. Both processes check the installation and ledger headers before
enrollment. The smoke run reopened an enrolled member after a restart,
observed 11 ledger responses with none off ledger and passed the first
five J-32 steps. The contact remained unverified. A different Google
client was refused before launching the browser. Neither check supplies
live Google proof or a completed J-32 observation.

### Combined platform projection for the provider run

The default smoke test above remains a preflight on dd10b701. For
the [combined platform build](https://github.com/afflom/prism-console/blob/bc4d1b5/docs/evidence/compiler-parts.md),
start with the exact file build/combined-live.json and a fresh output
location for build/combined-bound.json. Use the same tools as the
preflight. All commands run from build/dispatch-model.

```sh
node bootstrap/combined-origin.mjs
node bootstrap/testnet-ledger.mjs --combined-bound build/combined-bound.json
node tests/combined-origin-review.mjs
node tests/combined-inventory.mjs
node tests/provider-demand.mjs --combined-live --smoke
```

| Stage | SHA-256 |
|---|---|
| Proposed measurement | `6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be` |
| Reviewed OAuth and peer origin | `33a3b0cb2dd06de5bbd065b3ab9537677de5bf30cf04a8321d1f36679b92baea` |
| Disposable installation | `ed96eadf29fda6776b4f3e8120fc7b262c7b009cfc6a0bafc7c37d240b9a34f3` |

The independent review compares the projected source, compiler layouts,
OAuth documents and issuer and peer declarations with the original. The
second step adds the private ledger adapter and changes just the origin
of J-23's expected client ID. The original inventory must still match
after restoring this one operand. The exception requires the exact
installation bytes. Eight substitutions failed. Native and portable
reproduced the installation byte for byte. Fresh keys change the
installation request and ledger on every run.

The HTTPS smoke test verified the installation and ledger headers
before exercising the account and typed-contact steps. It observed
11 ledger responses. For the provider holder, use the following
command instead of the default server and use the printed arguments
with the existing two-proof instructions above.

```sh
node tests/provider-demand.mjs --combined-live --serve "$GOOGLE_CLIENT_ID"
```

Use `IMAGE=build/publisher-combined-bound.json`. The listener is
restricted to bridge.test on loopback. Never map the stable hostname.
The preflight supplies no Google proof. The projected image differs
from the proposed measurement and cannot establish a release verdict
for that measurement.

### Retained member on ed96eadf

The same installation image also passed all 26 public probes on a
retained member profile after disposable enrollment. The run checked
63 enrollment responses across three restarts, with zero off-ledger
responses. The test verified the session's ledger, installed digest,
the bound client ID and all other journey definitions. It then started
a fresh process with the three local identity authorities and observed
the four ordered J-14 reads. This run does not use Google credentials.

Set BRIDGE to build/dispatch-model from #8 at 07447fe or its integration
at 4874340. Use a fresh destination for the private image copy.

```sh
cp -n build/publisher-combined-bound.json "$BRIDGE/build/"
export PRISM_DISPOSABLE_IMAGE_SHA256=ed96eadf29fda6776b4f3e8120fc7b262c7b009cfc6a0bafc7c37d240b9a34f3
node tests/retained-identity.mjs "$BRIDGE" --browser-checks --all-probes --combined-live
```

### Disposable issuer transport for the operator review

Start with build/issuer-transport.json from #8 at 5a9de49. Use a fresh
build directory for the bound outputs. The original combined-live
commands still select 6d0bb02f.

```sh
node bootstrap/combined-origin.mjs --issuer-transport
node bootstrap/testnet-ledger.mjs --issuer-transport-bound build/issuer-transport-bound.json
node --max-old-space-size=2700 tests/combined-origin-review.mjs --issuer-transport
```

The first step changes e78f20a3 to c6a19fc9 at bridge.test. The second
keeps kernel e3cd5975, binds the isolated SQLite adapter and sets the
J-23 comparison to the model's exact client ID. The resulting image
is 8,322,173 bytes. Native and portable rebuilds both reproduced
`d5e40d055a6745ce37864b92fa5153b54459ef51deb4f9492848ce4cac774fde`.
The fixture request hashes to
`98d526a5452c080484510db092bec5e80997902af2fc2edb86edc41e69fac9c6`.
An actual disposable run generates fresh issuer keys and pins its own
request. No public publisher or production identity is involved.

Use the matching #8 bridge with the d5e40d05 entry in
tests/disposable-workspace.mjs. Place the image in that checkout's
build directory and set BRIDGE to its build/dispatch-model directory.

```sh
export PRISM_DISPOSABLE_IMAGE_SHA256=d5e40d055a6745ce37864b92fa5153b54459ef51deb4f9492848ce4cac774fde
node tests/retained-identity.mjs "$BRIDGE" --browser-checks --all-probes --issuer-transport
```

Chromium passed all 26 public probes on the retained member profile,
including the ordered J-14 authority reads. The enrollment checked
63 responses and three restarts with no off-ledger responses. These
checks cover the isolated image. They leave the full journey record
and the real provider requirements open.

### Provider preflight on d5e40d05

Use the issuer installation above and the same Chromium environment
as the earlier provider preflight.

```sh
node tests/combined-inventory.mjs --issuer-transport
node tests/provider-demand.mjs --issuer-transport --smoke
```

The inventory review checks both image hashes and the exact three-part
J-23 comparison. It rejects eight changes, including a different client,
a changed postcondition and a copy with one extra byte. The launcher
also refuses a conflicting PRISM_DISPOSABLE_IMAGE_SHA256. The smoke
test observed 11 ledger responses and the first five J-32 steps. It
retired the installation without granting verified-link credit.

For the separately authorized two-proof procedure, start the holder
with `node tests/provider-demand.mjs --issuer-transport --serve "$GOOGLE_CLIENT_ID"`
and use the printed arguments with the provider capture. Its image is
build/publisher-issuer-transport-bound.json. The older --combined-live
and default modes select their original images.

### J-29 with both operator edits on the issuer installation

The installation is d5e40d05. The delegated SDK extracted CompilerIdentity
and KernelIdentity with successive chunk widths of 32,768 and 24,576.
The independent source assembler and the SDK agreed on all 8,324,745
bytes of successor `e2e594fb723790ed0d6bcaea5b911f4af01d52bad86952b78910ec9f0d6bd830`
with kernel 2cd71fc2. The comparison rejected 14 altered plans or review
subjects and the upload guard rejected 12 altered plans. After 25 private
parts and one commit the owner revoked access. A retry after restart got
401. A fresh Chromium profile reproduced five files and 25 parts in each
of two runs (39 and 36 checked responses). The retained maintainer session
checked six further responses each time.

Set BRIDGE, EVIDENCE and STABLE to the absolute build/dispatch-model
directories at #8 50c7552, #34 2234607 and #38 7adfa85. Use the isolated
issuer setup above, including the reviewed projection and Chromium.

```sh
export PRISM_DISPOSABLE_IMAGE_SHA256=d5e40d055a6745ce37864b92fa5153b54459ef51deb4f9492848ce4cac774fde
node tests/operator-stage-inputs.mjs "$BRIDGE" "$STABLE"
node tests/agent-handoff-demand.mjs --issuer-transport "$BRIDGE"
node tests/agent-handoff-demand.mjs --issuer-transport "$BRIDGE" "$EVIDENCE" "$STABLE"
```

The ordered SHA-256 of path, NUL, payloadBase64 and newline per chunk was
`23ffa4e59eca672659db285b064ef697bf8d66bb03f88120f61506ca97541858`.
The title-only edit also has 396 chunks. The comparison refused the other
stream, its successor, a missing successor and the installation as successor.

The last command exited 1. The archived 1.51.0 receiver with disposable
keys accepted 394 of 397 records, refusing runtime capabilities, standards
witness and capability transcript. These records cannot supply a signed
publisher inventory. The maintainer's first release signature is for chunk
zero of /artifacts/prism-workspace-source.json, before the first stage write.
The head follows the chunks and the graph requires a separate signature.
The browser observed no submitGraphDelta. J-29 stays incomplete.

### Shared browser installation and provider checks

Use the [shared browser](shared-browser.md) from #8. The candidate,
origin projection and installation are three distinct inputs. Keep the
earlier issuer controls in their original files. From build/dispatch-model
use an empty destination for the two new projection files.

```sh
node bootstrap/combined-origin.mjs --shared-browser
node bootstrap/testnet-ledger.mjs --shared-browser-bound build/shared-browser-bound.json
node --max-old-space-size=2700 tests/combined-origin-review.mjs --shared-browser
node tests/combined-inventory.mjs --shared-browser
node tests/provider-demand.mjs --shared-browser --smoke
```

| Input | SHA-256 |
|---|---|
| Candidate | `51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb` |
| Origin projection | `54f8874a15f21cccdc577811a4ed6652f7938b863472f9e38972ce47e17b1841` |
| Isolated installation | `b2414887ea4a2577dd863eb065844b8b6afe5712bb3cfa847da7731fc9a0ebc6` |
| Installation kernel | `1ef6c15af64e5a86a74bc95e4dfcb9fd03995c0bb5ceac708cefc0974ae58be8` |
| Fixture request | `19fd42d725333fecf058e649c838745f787356f84103997be7c1b122ce2195be` |

The origin projection occupies 8,348,130 bytes. Isolating the ledger and
binding J-23 to the bridge client preserves the kernel and yields 8,354,444
bytes. Independent traversal verified the model, layouts, client and ledger.
Each of the three inventory pairs refused all eight alterations. The provider
launcher refused a conflicting d5e40d05 installation digest.

For the retained Chromium session, set BRIDGE to the matching #8
build/dispatch-model directory with the same installation file.

```sh
export PRISM_DISPOSABLE_IMAGE_SHA256=b2414887ea4a2577dd863eb065844b8b6afe5712bb3cfa847da7731fc9a0ebc6
node tests/retained-identity.mjs "$BRIDGE" --browser-checks --all-probes --shared-browser
```

For a fresh checkout without #8 intermediates, install the zstd CLI and
run `node tests/shared-browser-fixture.mjs` instead of the two builds.
The two compressed differences restore the public candidate from the
tracked handoff-files seed and the disposable projection from that
candidate. They contain no session data. The script verifies the parent,
patch and result digests and refuses to overwrite a mismatched file.
The independent origin review above still requires the intermediate
origin projection from the first build command.

Both engines reproduced b2414887. The smoke run observed 11 ledger
responses and the first five J-32 steps. For authorized live consent,
use `node tests/provider-demand.mjs --shared-browser --serve "$GOOGLE_CLIENT_ID"`
and the launcher's exact printed arguments. Keep both proofs, the
profile and the exported installation local. Preflight earns no
verified-link credit.

### J-29 on the shared browser

Use #8 at b5d8a15 for BRIDGE and #38 at 7adfa85 for STABLE. Set both
to absolute build/dispatch-model directories. Copy both public inputs
from the fixture into BRIDGE/build. Run from #27 with Chromium configured.

```sh
node tests/shared-browser-fixture.mjs
export PRISM_DISPOSABLE_IMAGE_SHA256=b2414887ea4a2577dd863eb065844b8b6afe5712bb3cfa847da7731fc9a0ebc6
node tests/operator-stage-inputs.mjs "$BRIDGE" "$STABLE" --shared-browser
node tests/agent-handoff-demand.mjs --shared-browser "$BRIDGE"
```

The source assembler and delegated SDK agreed on 8,357,016 bytes with
SHA-256 `afcd3f268a6c8c694d352bca1cc234305b9f4484b35d67903c8082235a34132b`.
The four operations apply the two lineage records, with compiler chunk
widths 32768 and 24576 respectively. All 14 substitutions and 12 changed
plans failed. The SDK saved 27 private records, checked 34 responses
and received HTTP 401 after revocation and restart. A fresh Chromium
profile reconstructed five files from 26 parts over 38 ledger responses.
The retained maintainer checked six more. No submitGraphDelta was observed.

The SHA-256 of the ordered staging stream uses path, NUL, payloadBase64
and newline per part. Each of these streams contains 396 parts.

| Unsigned input | Ordered SHA-256 |
|---|---|
| Selected browser | `ea605e315128f210c02b5dc4278cce5e7279d1d16592c81bc615e31adf977b88` |
| Disposable installation | `001f3c1910cd21e6a8a888ff45e749ddc7505ee95234570cace7aff0a513641c` |
| Four-operation successor | `235b6675ef6e77c0b0d388d38af66ce40610b46193fc352564f1bfcb6b4042d1` |
| Title-only control | `5f1f17d4f777413eb6a4613dba5e7bb3241f15ba60c8e0fae21a47b4465dd213` |

The comparison refused all three alternate streams, the wrong successor,
a missing successor and the installation as successor. These are unsigned
comparisons. They supply no publisher staging receipts.

To exercise the archived receiver, set EVIDENCE to the #34 build/dispatch-model
directory at c18dc20. Rerun the command above with the two additional
directories on the same command line.

```sh
node tests/agent-handoff-demand.mjs --shared-browser "$BRIDGE" "$EVIDENCE" "$STABLE"
```

The repeat SDK run reproduced afcd3f26 and the same five files and 26
parts. It checked 40 ledger responses in the new profile and six in the
retained session. The archived receiver verified 394 of 397 records and
exited 1. It refused runtime capabilities at position 98, the standards
witness at 175 and the capability transcript at 176. No complete inventory
digest was issued. The queue was unchanged and no submission took place.

### J-32 holder observation on b2414887

[Casey's operator report](https://github.com/afflom/prism-console/pull/27#issuecomment-8004023356)
records six of six browser steps in three Chromium contexts on b2414887.
The operator observed a Google link with an account-bound nonce, recovery,
unlink and rejection of the old session and a fresh proof. The owner key
remained usable. The report records five sealed provider events and 35
checked responses with none off ledger. The operator independently replayed
the redacted index at 448989e. The public review pin is
`3f6c4cd441e31027e621c713df6f131564f2d5be70ea8743dc97ef4d014688d1`
and the recovery digest is
`b6534383b0c8651ce2f63aab51053b080aa512810f1fe84ba228b6ff6571df56`.
This observation used a different installation session from the peer runs.
It cannot be added to a different run's observed count.

The operator used a local capture adjustment because the reviewed
postcondition names the protocol field id_token. The checked-in scanner
exempts only that exact postcondition on a canonical J-32 record. It checks
all other fields for markers and all original bytes for forbidden values.
After restoring the fixture, run `node tests/provider-capture-redaction.mjs`
to verify unchanged action, readback and observation bytes and 20 refusal
controls. The test uses synthetic values. It does not reproduce live consent.

The [account holder's clean replay](https://github.com/afflom/prism-console/pull/27#issuecomment-8004233270)
at 3897555 checked all 17 saved records, including the three that contain the
postcondition. The review and recovery digests above matched, J-32 remained
observed and the session passed. The holder kept the records private and
performed no new sign-in.

The [namespace refresh correction](https://github.com/afflom/prism-console/pull/8#issuecomment-8004520408)
changes the browser code after this run. Treat 51a56416 and the corresponding
b2414887 installation as historical observations. Rebuild the installation
and repeat the journey checks for a new release subject. The previous
holder's evidence is bound to the old installation.

## Retaining a J-30 review from the provider launcher

Both launcher modes print the SHA-256 of the canonical J-30 review index.
By default the local worker retires that index with its workspace. To keep
the 16 redacted files, select an absolute path in private storage outside the
checkout and the disposable workspace. The final directory may be new under
an existing parent or an empty directory owned by the operator with mode
0700. Use a new directory for each installation. Leave the J-32 recorder
pointed at a separate directory.

```sh
node tests/provider-demand.mjs --shared-browser --smoke --j30-evidence "$PRIVATE_ROOT/smoke-j30"
node tests/provider-demand.mjs --shared-browser --serve "$GOOGLE_CLIENT_ID" --j30-evidence "$PRIVATE_ROOT/holder-j30"
node tests/provider-demand-review.mjs "$PRIVATE_ROOT/holder-j30" "$J30_REVIEW_SHA256"
```

Set J30_REVIEW_SHA256 to the digest printed by the corresponding launch.
The last command checks file permissions, the review hash, all referenced
records and redaction after retirement. Running it without arguments exercises
CLI and path controls only. No profile, TLS material or worker state is
exported to the evidence directory. Keep the records private.

Smoke and serve each passed the retained-file check on the historical
b2414887 fixture. Serve was retired without signing in. Smoke proves no
live provider result. To combine steps from one installation, capture J-32
while that same serve process is running and keep both review pins. A
separate smoke run has its own installation and cannot contribute coverage.

## Combined browser installation on 72effce9

From build/dispatch-model in a fresh checkout use
`node tests/shared-browser-fixture.mjs --combined-browser` to reconstruct
the two public inputs. The fixture checks all parent, patch and output
digests and refuses an existing file with different bytes. It contains
no member profile, keys, service database or provider observations.

For a full rebuild, start with the #8 combined-browser.json and empty
output paths. The fixture and rebuild gave identical bytes in separate
directories. The origin review requires the intermediate file as well.

```sh
node bootstrap/combined-origin.mjs --combined-browser
node bootstrap/testnet-ledger.mjs --combined-browser-bound build/combined-browser-bound.json
node tests/combined-origin-review.mjs --combined-browser
node tests/combined-inventory.mjs --combined-browser
node tests/combined-browser-ledger.mjs
node tests/testnet-ledger.mjs --combined-browser-bound
node tests/provider-demand.mjs --combined-browser --smoke
```

| Input | SHA-256 |
|---|---|
| Candidate | `72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800` |
| Origin only | `41abd4e953115325a93d27ca639b6ca50a6e72ca057a30a586824eff1763b88a` |
| Isolated installation | `433f5b29623504bf87271cf7913281c75d7112aa610333360ffa51247e1ba89f` |
| Isolated kernel | `967ae43374ed5c0d68cd98c9d16d651f8855925eb4a49883d1e43458f66ac39d` |
| Fixture request | `4f3aa68606ad597df2decb931c044baf8c3e5642cdd84754e80ac210572f4c9a` |

The installation is 8,002,598 bytes. The worker passes the kernel separately
from the request to kernelAnswer and carries the installation through
the replay context. Both engines reproduced the complete installation.
The eight inventory alterations failed. Cold GET and POST requests returned
503. Single, multiple and complete invalidations left the second ledger
untouched. Two SQLite ledgers, cold reopen and six refusals produced
zero public workspace calls. The J-30 smoke test and first five J-32
steps ran locally with 11 ledger responses. This grants no live link or
publisher credit and does not transfer any result from b2414887.

### J-29 on the combined installation

Use #8 at 77d0daa as BRIDGE. From #27, restore the public fixture and
copy both of its combined images to BRIDGE/build. Use a fresh profile
and disposable ledger. No external publisher is needed.

```sh
node tests/shared-browser-fixture.mjs --combined-browser
export PRISM_DISPOSABLE_IMAGE_SHA256=433f5b29623504bf87271cf7913281c75d7112aa610333360ffa51247e1ba89f
node tests/agent-handoff-demand.mjs --combined-browser "$BRIDGE"
```

The independent kernel was
`a3b44d5fe05c6786e39264c1f42dc4fd493db9555f81edabf30b41ce65287796`.
The two lineage records and chunk-width changes produced 8,005,170 bytes
with SHA-256 `df1b9a928986f343cba6f84d9603a4bdeb7a474c830158a5971143cd4a53b487`.
The delegated SDK matched every byte. The test refused 14 substitutions
and 12 altered plans. It saved 27 private records, checked 34 agent
responses and received HTTP 401 for a revoked retry after restart.
A new Chromium profile read five files in 26 parts over 38 ledger responses.
The maintainer rechecked six responses. No publisher write occurred.

For the independent archived receiver, append the dispatch-model directories
from #34 at f152107 and #38 at 132f0f2 to the agent command.

```sh
node tests/agent-handoff-demand.mjs --combined-browser "$BRIDGE" "$EVIDENCE" "$STABLE"
```

The repeat matched the same successor. The 1.51.0 archived kernel checked
381 of 384 posts for the 1.52.0 assembly with 211 bundle parts. The hash
of accepted rows was
`ea814ed4d28c3d636988893ceabd8572034f6689339cdbb6b9129b40b27f2684`.
The receiver rejected runtime-capabilities.json, standards-conformance-witness.json
and capability-conformance-transcript.json under /artifacts/. The command
propagated exit 1, the inventory hash was null, the queue was unchanged
and no submission occurred. A complete publisher inventory remains open.

#### J-29 ordered receiver inputs

With the same BRIDGE and #38 at 132f0f2 as STABLE, use the two
dispatch-model directories as arguments from the #27 dispatch-model directory.

```sh
node tests/operator-stage-inputs.mjs "$BRIDGE" "$STABLE" --combined-browser
```

The browser plan and independent receiver must agree on every path
and base64 payload in sequence. For each part the SHA-256 input is
the path, a NUL byte, the base64 text and a newline.

| Input | Parts | Stream SHA-256 |
| --- | ---: | --- |
| Candidate 72effce9 | 382 | `fd56a4b79c3c1a184dee26ea387fc7da4f600203cde4e145b4599ae9c6b88dd6` |
| Installation 433f5b29 | 383 | `d469615d278e369fdcc5524b77db20f9ec2a153cfaec34f0c7dcf76492ec9558` |
| Four edits df1b9a92 | 383 | `5f6d0c5445d3068ae0a8ce4497bb8372bcbcafeb49b33466fc3b2c95e4233c24` |
| Title only 4ebba421 | 383 | `16d2be351211ad7cf235e137cc9e43cdeb7c4397142ec9a28deddbaa937f8ad9` |

The test rejects the three other streams paired with the four-edit
successor. It also rejects a title edit, an absent successor and the
installed image paired with the correct stream. All inputs are unsigned.
No parts were sent to a publisher.

### Unsigned request for a second reserved origin

This [unsigned request](combined-review-request.json) uses the public
[review.test model](../../build/dispatch-model/tests/combined-review-origin.json)
with a bound OpenID issuer and /oauth/identity/jwks.json. The starting
image is 72effce9. This exercises packaging only. It predates the reader
session fix and must stay isolated from real accounts. No host, credentials,
grant store, directory or ledger is provisioned by these commands.

Run from build/dispatch-model with new output paths. The digests below
are specific to this fixture. For another reviewed model, verify each
new digest independently before passing it to the next command.

```sh
node tests/shared-browser-fixture.mjs --combined-browser
model=tests/combined-review-origin.json
m=ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04
bound=build/combined-review-bound.json
b=9de8dd4a1074086adce748fe0f4b7c2017fb6ddb29c489889a90dc61fb8d9aa2
image=build/publisher-combined-review.json
i=a05a62a710f8338e9d42bd22c498307e9e6d6ddd1ec62e81c4b3211cd1ebd782
r=622f5bfe5508779d24f55628a5f58e61b1413b125e26837d61788f685172d1a1
node bootstrap/combined-origin.mjs --combined-browser --model "$model" "$m" "$bound"
node bootstrap/testnet-ledger.mjs --combined-browser-bound "$bound" --model "$model" "$m" "$b" "$image"
node bootstrap/package-slot.mjs build/combined-review-slot --model "$model" "$m" "$image" "$i"
node tests/combined-review-request.mjs
node tests/reviewed-replay.mjs "$model" "$m" "$image" "$i" "$r"
node bootstrap/package-slot.mjs build/combined-review-slot --model "$model" "$m" "$image" "$i" "$r"
(cd build/combined-review-slot && sha256sum -c SHA256SUMS)
```

The first package command prints the request without creating the slot.
The image contains 8,002,598 bytes in 211 bundle parts. Both engines
agreed on MCP and GraphQL replay and refused two wrong issuers and two
wrong resources each. Four additional checks rejected a missing issuer,
wrong model digest, wrong input image digest and crossed client. All six
package files verified, including the 1.51.0 recovery archive.

A team installation needs a publisher-assigned HTTPS origin, matching public
client and peer audience, public issuer model, isolated bindings and an
independently authenticated installation receipt. The origin must be
reachable before a second agent can test a fresh private workspace session.

### Session-corrected offline installation

The [second unsigned request](session-review-request.json) starts with
[the #8 signer correction](https://github.com/afflom/prism-console/blob/a0c3883/docs/evidence/stage-ports.md#pending-replies-across-signer-changes).
Its public seed patch restores 1638ad93 from 72effce9. Rebuild in a clean
output directory using the same public model. For the final Chromium
comparison also build the previous a05a62a7 fixture as described above.

```sh
node tests/shared-browser-fixture.mjs --reader-session
seed=build/reader-session.json
s=1638ad93aa9a87d2f4b65af26700d7ee5d173b4d4cb074dceca9cde7bd57cf51
model=tests/combined-review-origin.json
m=ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04
bound=build/session-review-bound.json
b=ea43b6441edfb85c6def7cabc98669a7c46933e1fb8aabb8d2807c58bc8a84d5
image=build/publisher-session-review.json
i=ce175d47cd622ae26c44186b2ddee417a03706d4f7da9b597cffdbc85390e62a
request=../../docs/evidence/session-review-request.json
r=e83c493026fe17093437081501a38017e88ee2bf78362b9cc058bff0d1154bdc
node bootstrap/combined-origin.mjs --reader-session --model "$model" "$m" "$bound"
node bootstrap/testnet-ledger.mjs --combined-browser-bound "$bound" --model "$model" "$m" "$b" "$image"
node bootstrap/package-slot.mjs build/session-review-slot --model "$model" "$m" "$image" "$i"
node tests/reviewed-replay.mjs "$model" "$m" "$image" "$i" "$r" --team "$seed" "$s" "$request"
node bootstrap/package-slot.mjs build/session-review-slot --model "$model" "$m" "$image" "$i" "$r"
(cd build/session-review-slot && sha256sum -c SHA256SUMS)
node tests/team-reader.mjs
```

The isolated package has 8,037,408 image bytes and 212 bundle parts.
All six manifest files matched. Chromium exercised ten delayed replies
on each emitted controller. The older controller accepted late results
after a subject switch, a credential change, a switch away and back,
and a lock and unlock. The corrected controller suppressed all eight
stale successes and errors while retaining the two current responses.
These are synthetic sessions on review.test. The team still needs a
publisher-hosted installation and a fresh-session private edit replay.

The independent team replay verified both the source and request before
loading the worker. Native and portable MCP both opened
`blake3:ddd015965b79879827b452d42aaa278c7951c812dec82ff7b0db9ae0a2ecbebc`.
This fixture covers late replies only. The [reader follow-up](https://github.com/afflom/prism-console/pull/8#issuecomment-8007363069)
tracks pending sends and retention of previously displayed data.
Keep this image isolated pending those checks.

### Clear the previous reader before sharing an isolated workspace

The [reset request](reset-review-request.json) uses the [ae4a084b
reader](https://github.com/afflom/prism-console/blob/432521c/docs/evidence/stage-ports.md#clear-the-reader-and-check-before-sending).
Restore the three development images and generate the earlier comparison
images using the two preceding sections. Run these commands from
build/dispatch-model with fresh output paths.

```sh
node tests/shared-browser-fixture.mjs --reader-reset
seed=build/reader-reset.json
s=ae4a084b4742f75bac480a939b57bee43378178a3391f521d3f2d2d9ccb5c241
model=tests/combined-review-origin.json
m=ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04
bound=build/reset-review-bound.json
b=c0d60f6d2c379e31db4529498c10e480acc5bf0dfff8a32ddabe126af4efcfaa
image=build/publisher-reset-review.json
i=4fb5dfd8e12b6176b3192b6d5f17fd741f22acf5b4bac029584b30a71ef5dc71
request=../../docs/evidence/reset-review-request.json
r=692a7f54cf979df8436e5cc6e3c4a3b5efc6b8a504c0f9e6b3c3d4fd1a4cc154
node bootstrap/combined-origin.mjs --reader-reset --model "$model" "$m" "$bound"
node bootstrap/testnet-ledger.mjs --combined-browser-bound "$bound" --model "$model" "$m" "$b" "$image"
node bootstrap/package-slot.mjs build/reset-review-slot --model "$model" "$m" "$image" "$i"
node tests/reviewed-replay.mjs "$model" "$m" "$image" "$i" "$r" --team "$seed" "$s" "$request"
node bootstrap/package-slot.mjs build/reset-review-slot --model "$model" "$m" "$image" "$i" "$r"
(cd build/reset-review-slot && sha256sum -c SHA256SUMS)
node tests/team-reader.mjs --reader-reset
```

The 8,038,116-byte image has 212 bundle parts and all six manifest
files verified. The Chromium comparison checks 30 delayed replies and
eight pending key lookups. Both ce175d47 and 4fb5dfd8 discarded stale
replies. Only 4fb5dfd8 also suppressed the old request after a lock,
subject change or newer navigation and cleared the reader on a signer
transition. Both retained a request when reloading the same key.
These checks run on the reserved review.test origin with synthetic data.
No deployment, account sign-in or publisher submission occurred.

Both engines opened the same MCP compiler source
`blake3:666955b8834f05df65c40325bd8882695884bc240c4d4dbace722c6868369c20`
and refused two wrong issuers and two wrong resources each.

### Check reader ownership without a drawer refresh

The [unsigned owner request](owner-review-request.json) uses the
[9b0920a0 build](https://github.com/afflom/prism-console/blob/0a495ec/docs/evidence/stage-ports.md#check-the-navigation-owner-independently-of-the-drawer).
This separate offline test leaves the enrollment fixture 4fb5dfd8 intact.
The browser comparison uses the three preceding review.test images.

```sh
node tests/shared-browser-fixture.mjs --reader-owner
seed=build/reader-owner.json
s=9b0920a0a5de29159a560c85a4247cc49bd34400378dcd3c893252b8941ca44d
model=tests/combined-review-origin.json
m=ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04
bound=build/owner-review-bound.json
b=67457f90aff969dd48710d3fbb090f33f57bfb2aa40fa4a694993e5feabce57e
image=build/publisher-owner-review.json
i=5cfacf62e63b419fbaa9e1bc5405b2d3ab6b7c1470e6fa4efc3c6106da813262
request=../../docs/evidence/owner-review-request.json
r=428a86fdb2acb5327b7c19d35b5afca5f262aedd00349cacca3364d3e46977d9
node bootstrap/combined-origin.mjs --reader-owner --model "$model" "$m" "$bound"
node bootstrap/testnet-ledger.mjs --combined-browser-bound "$bound" --model "$model" "$m" "$b" "$image"
node bootstrap/package-slot.mjs build/owner-review-slot --model "$model" "$m" "$image" "$i"
node tests/reviewed-replay.mjs "$model" "$m" "$image" "$i" "$r" --team "$seed" "$s" "$request"
node bootstrap/package-slot.mjs build/owner-review-slot --model "$model" "$m" "$image" "$i" "$r"
(cd build/owner-review-slot && sha256sum -c SHA256SUMS)
node tests/team-reader.mjs --reader-owner
```

Both engines opened source
`blake3:f6186a3f77f07237b69f1b7691c8f249e7c0c477411a6a2fce369743f986590a`.
The image occupies 8,040,604 bytes in 212 parts. All six package files
verified. Chromium checked 40 delayed replies, 12 pending key changes
and ten cases without an immediate drawer refresh. Only 5cfacf62 passed
the simulated 401, enrollment, startup, first certificate and tab cases.
The checks used synthetic data and sent no publisher request.

### Combined signing reader for founding access

The [unsigned request](signing-review-request.json) is for review.test.
The delta restores the unchanged d8319ec2 candidate from the previous
9b0920a0 input. Projection and packaging produce distinct bytes for this
isolated installation. From build/dispatch-model use new output paths.

```sh
node tests/shared-browser-fixture.mjs --reader-signing
seed=build/reader-signing.json
s=d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0
model=tests/combined-review-origin.json
m=ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04
bound=build/signing-review-bound.json
b=c6fc5618abe65b97f9e07a9b400a459ccce2fa0f4697c300d972aa0dbf4c73f9
image=build/publisher-signing-review.json
i=2ba3524f17974a9bb0f27667cfafd13f704c577ff9b037ce17f6a60ace284402
request=../../docs/evidence/signing-review-request.json
r=076a7ae1b3f7007691fc76793c8df317230f5ae99b52ba17d785eb904eb846c7
node bootstrap/combined-origin.mjs --reader-signing --model "$model" "$m" "$bound"
node bootstrap/testnet-ledger.mjs --combined-browser-bound "$bound" --model "$model" "$m" "$b" "$image"
node bootstrap/package-slot.mjs build/signing-review-slot --model "$model" "$m" "$image" "$i"
node tests/reviewed-replay.mjs "$model" "$m" "$image" "$i" "$r" --team "$seed" "$s" "$request"
node bootstrap/package-slot.mjs build/signing-review-slot --model "$model" "$m" "$image" "$i" "$r"
(cd build/signing-review-slot && sha256sum -c SHA256SUMS)
```

Native and portable MCP opened source
`blake3:cef0a9df340de998038c8765a658657b771a2718967fcf98b7e4cdffb177df66`.
Both matched GraphQL and refused the two wrong issuers and two wrong
resources. The 8,072,428-byte package passed all six file checks.
This is an isolated reproduction input. No live installation is implied.

### Founding access and a resumed contribution on 2ba3524f

Prepare the combined signing reader above. Use a new output path,
Node 24.22.3 and Chromium 156.0.8078.79 in build/dispatch-model.

```sh
export PRISM_DISPOSABLE_IMAGE_SHA256=2ba3524f17974a9bb0f27667cfafd13f704c577ff9b037ce17f6a60ace284402
CHROMIUM=/usr/bin/chromium node --max-old-space-size=4000 tests/founding-access-review.mjs --retained build/founding-signing.json --revision
```

The [redacted access report](founding-signing-reader.json) covers
enrollment, the directory transition, two local governance changes and
agent authority. The same invocation additionally checks private resume
in [founding-revision.mjs](../../build/dispatch-model/tests/founding-revision.mjs).
Revision references and keys stay out of the report.

* Chromium enrolled an ordinary member. The run checked 62 enrollment
  responses across three restarts, 12 transition responses and six
  retained responses with no off-ledger responses. The member could
  neither self-assign access nor approve the first proposal.
* A separate disposable steward key authorized the private directory
  transition. The original steward alias proposed the founding records.
  The new maintainer approved them through the console. Native and
  portable readback confirmed six maintainer bindings including
  uor://uor.foundation and its SCM resource. The explicit steward role
  remained with the reserved steward. The new maintainer proposed the
  second member's access and the existing steward alias independently
  approved it. This establishes the need for independent approval.
  The run used one existing reviewer and did not test every other
  eligible reviewer.
* A separate SDK process used its own key as a contributor, compiled
  435 bytes and failed five privileged probes. It previewed and sealed
  a title edit, closed its session and reconnected after the gateway
  restarted. A wrong draft key produced REVISION_UNAVAILABLE. With the
  original draft key the contributor recovered the same checkpoint and
  operations. The operator account took no part in saving or reopening.
* The two graph versions 1.53.0 and 1.54.0 existed only on this disposable
  ledger. The workspace was retired. No human signed, no production user
  joined and no live provider journey is credited.

### One additional foundation binding for a second founder

[Separate observations](founder-rights.json) on 2ba3524f leave the
original access report intact. Use the same disposable setup as above.

```sh
export PRISM_DISPOSABLE_IMAGE_SHA256=2ba3524f17974a9bb0f27667cfafd13f704c577ff9b037ce17f6a60ace284402
CHROMIUM=/usr/bin/chromium node --max-old-space-size=4000 tests/founding-access-review.mjs --retained build/founder-rights.json --founders
```

1. Enroll the second person under their own custody key. The package
   operator needs the subject, publicKeyRaw and verified enrollment
   report for this installation. The private control socket's
   [prepare operation](../../build/dispatch-model/verifier/steward-command.mjs)
   builds the maintainer certificate receipt. The pinned steward must
   authorize those exact bytes, including image, package, directory
   digests, subject and key fingerprints, and current sequence. The
   operator supplies the detached signature with the same inputs to
   apply, then checks the reopened gateway and persisted access. This
   is the operator handoff. It grants a directory certificate. The
   modeled graph alone cannot issue one.
2. After the founding proposal established the original four steward
   and second founder's six maintainer bindings, the second founder
   proposed one upsert_role_binding on their own uor://uor.foundation
   resource with role steward. Early promotion failed. The existing
   steward approved independently and the proposer promoted it.
3. Following gateway restart and profile reopen, both identities still
   reported isMaintainer. The binding key is subject plus resource.
   The new steward row replaces that resource's maintainer row, leaving
   five other maintainer rows, including SCM. The first founder kept
   all four steward rows. The directory digest stayed identical and
   uor://uor.foundation remained organizational steward.
4. The original founder then proposed one contributor grant. The
   second founder approved it in the fresh session. The original
   founder promoted it. The ordinary recipient's whoAmI still reported
   member with no embedded bindings. The separate roleBindings query
   returned the contributor grant. This verifies the combined rights,
   without attributing approval solely to a graph role.

The two distinct synthetic signers stand in for the two humans. The
second founder's key remained in the browser. The companion revision
run tests delegated credentials separately. All versions and approvals
are disposable. No real human signature or production handoff occurred.

### Signing reader handoff and provider checks

From build/dispatch-model, set BRIDGE to the same directory in #8 at
8373340. Use a fresh disposable installation and Chromium profile.

```sh
node tests/shared-browser-fixture.mjs --reader-signing
cp build/reader-signing.json build/publisher-signing-review.json "$BRIDGE/build/"
export PRISM_DISPOSABLE_IMAGE_SHA256=2ba3524f17974a9bb0f27667cfafd13f704c577ff9b037ce17f6a60ace284402
node tests/agent-handoff-demand.mjs --reader-signing "$BRIDGE"
node tests/provider-demand.mjs --reader-signing --smoke
node tests/provider-demand-review.mjs
node tests/provider-link-hosted-review.mjs
```

J-29 compared the delegated SDK with the independent assembly on review.test.
All 8,075,000 bytes matched SHA-256
`1b415fc5c5b602e0fd788b7b32c0f0fbeefa3f525909c76216e3d94f9ebe5cde`.
The comparison refused 14 substitutions and 12 altered plans. The agent
saved 28 private records over 35 responses. A revoked retry returned 401
after restart. A fresh profile read five files in 27 parts over 41 ledger
responses. The maintainer rechecked six responses without publisher writes.

Append "$EVIDENCE" "$STABLE" from #34 at fcc4d33 and #38 at 132f0f2
to the handoff command for the archived 1.51.0 receiver. It accepted
384 of 387 posts for 1.52.0, with accepted row hash
`e41a74229feb6525bf3b95fbe31e28a09bae834e752dbbb2b44103a71b1052dc`.
Runtime capabilities, the standards witness and capability transcript
were refused. Exit 1 and a null inventory hash preserve this failure.
No submission occurred.

The separate smoke run checked J-30 and the first five J-32 steps over
11 ledger responses. It kept the contact unverified and retired the
temporary installation. The older combined image still used bridge.test
and passed its smoke run over ten responses. Hosted report controls use
synthetic inputs. J-32 still needs a real provider link.

### Combined enrollment installation and provider preflight

The isolated review.test image is derived from #8 at d7462db9.
The [request](enrollment-review-request.json) is unsigned. From
build/dispatch-model with fresh output paths run

```sh
node tests/shared-browser-fixture.mjs --enrollment
seed=build/enrollment.json
s=3eb80adff31555b29a5df2cbc29ee27355c1891fbd7d9abbf301c17a65ac7de1
model=tests/combined-review-origin.json
m=ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04
bound=build/enrollment-review-bound.json
b=293ab6bc582c080e55c516959904d22195a7ef6aa222c09750cf73787701ae59
image=build/publisher-enrollment-review.json
i=f57cd66fc0484dbfad343d9dedc5bc23eb9d638223954d7cc6a046f123135403
request=../../docs/evidence/enrollment-review-request.json
r=7a45677f585cd1ea120f90e3a6d6ab6578399dfeb76e46e37708e1276efbae4c
node bootstrap/combined-origin.mjs --enrollment --model "$model" "$m" "$bound"
node bootstrap/testnet-ledger.mjs --combined-browser-bound "$bound" --model "$model" "$m" "$b" "$image"
node bootstrap/package-slot.mjs build/enrollment-review-slot --model "$model" "$m" "$image" "$i"
node tests/reviewed-replay.mjs "$model" "$m" "$image" "$i" "$r" --team "$seed" "$s" "$request"
node bootstrap/package-slot.mjs build/enrollment-review-slot --model "$model" "$m" "$image" "$i" "$r"
(cd build/enrollment-review-slot && sha256sum -c SHA256SUMS)
```

The installed image contains 8,155,175 bytes. All six package files
passed checksum verification. Native and portable MCP matched GraphQL
on source `blake3:487380ac3e4a0441dc2d1ee4e9489a5ed153ec2b0ee332ab0974d52e957e67d4`.
Both rejected two wrong issuers and two wrong resources. The J-23
client metadata URL is the only allowed journey operand change.
The two inventories passed and eight substitutions failed.

```sh
node tests/combined-inventory.mjs --enrollment
CHROMIUM=/usr/bin/chromium node tests/provider-demand.mjs --enrollment --smoke
node tests/provider-demand-review.mjs
node tests/provider-link-hosted-review.mjs
```

The fresh profile completed J-30 and the first five steps of J-32.
Ten ledger responses confirmed that the contact stayed unverified.
The hosted report test rejected 19 synthetic alterations. Live provider
verification and the remaining J-32 steps remain outstanding.

### Enrollment access and delegated handoff

Use the isolated installation above. Set `runtime`, `release` and
`stable` to the absolute dispatch-model directories from #8 at
96fa103, #34 at fcc4d33 and #38 at 132f0f2 respectively.

```sh
export PRISM_DISPOSABLE_IMAGE_SHA256=f57cd66fc0484dbfad343d9dedc5bc23eb9d638223954d7cc6a046f123135403
export CHROMIUM=/usr/bin/chromium
node --max-old-space-size=4000 tests/founding-access-review.mjs --retained build/founding-enrollment.json --revision
node --max-old-space-size=4000 tests/agent-handoff-demand.mjs --enrollment "$runtime" "$release" "$stable"
```

The [redacted access report](founding-enrollment.json) records six
approved bindings for a fresh member promoted by a disposable steward.
All 63 enrollment responses went through the ledger, across three
restarts. Six resumed approval checks and twelve member transition
checks passed. A separate contributor sealed a 435-byte edit and
resumed it after restart. The wrong draft key failed.

The delegated SDK produced the independent operator's exact 8,157,747
bytes, SHA-256 `d1e1245dde35046bf170a1e0af78044dbc5e704ee9f462554f5c3eb22967a451`.
Fourteen substitutions and twelve altered plans failed. The agent
saved 29 records over 36 responses. A fresh reader verified all five
files and 28 parts over 39 ledger responses. The maintainer rechecked
six responses without publisher writes.

The handoff command still exits unsuccessfully at the archived 1.51.0
receiver. It accepted 388 of 391 posts. Runtime capabilities, standards
witness and capability transcript failed at 100, 174 and 175. Accepted
rows hash to `49a100d4db5ae5a07ae638088674687a7cf6cb1b3e47e686cb98787f64e0bf47`.
No inventory or submission resulted. J-29 remains open.

### Combined worker assembly fixture

For the independent assembler on #8 at f3b1f42, copy the freshly built
build/combined-enrollment.json into this branch's build directory.

```sh
model=tests/combined-review-origin.json
m=ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04
bound=build/combined-enrollment-review-bound.json
b=3b9464d6f4c81d72907e69c1ee5697142f6522033c8adb3aaf3d8fe37ab831aa
image=build/publisher-combined-enrollment-review.json
node bootstrap/combined-origin.mjs --combined-enrollment --model "$model" "$m" "$bound"
node bootstrap/testnet-ledger.mjs --combined-browser-bound "$bound" --model "$model" "$m" "$b" "$image"
node tests/combined-inventory.mjs --combined-enrollment
```

The 8,164,012-byte isolated installation hashes to
`9f5fe4e917bc1ae7415590a79a3d4cae12d88faae2a6f208ed555ca0613c3c95`.
Copy it alongside the original input on #8 to check signing assembly.
Both inventories passed, including the review.test J-23 operand.
Eight substitutions failed. The earlier installation results and
conformance reports are specific to 3eb80adf.

To compare the SDK with the independent assembler, set `runtime`,
`release` and `stable` to the absolute dispatch-model directories from
#8 f3b1f42, #34 cba173e and #38 132f0f2 respectively.

```sh
export PRISM_DISPOSABLE_IMAGE_SHA256=9f5fe4e917bc1ae7415590a79a3d4cae12d88faae2a6f208ed555ca0613c3c95
export CHROMIUM=/usr/bin/chromium
node --max-old-space-size=4000 tests/agent-handoff-demand.mjs --combined-enrollment "$runtime" "$release" "$stable"
```

The SDK matched all 8,166,584 bytes of
`44c9ce54c3800737d99f200dcd4eb1ee7e143f1c4130f32ede67e9167e50ede5`.
Fourteen substitutions and twelve changed plans failed. The agent saved
29 records over 36 responses. The reader checked five files and 28 parts
over 39 responses. The maintainer rechecked six without publisher writes.
The command fails at the archived receiver. It accepted 388 of 391 posts
with row hash `5dfdfd928120fb217105703af0920f25bf95cb8c97c893932f68b111cfe0b427`.
The runtime declaration and both pending evidence documents failed
at 100, 174 and 175. No inventory resulted, the queue stayed unchanged
and there was no submission. J-29 remains open.

### Shared enrollment installation

Build [the shared input on #8](https://github.com/afflom/prism-console/blob/fca6a06/docs/evidence/shared-enrollment.md)
and copy build/shared-enrollment.json into this branch. The
[unsigned review request](shared-enrollment-review-request.json)
names isolated services only. Run with new output paths.

```sh
set -e
model=tests/combined-review-origin.json
m=ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04
image=build/publisher-shared-enrollment-review.json
i=e24d805dc48d7cbecf7556a88c5885ac3d7fe326a3b99eec96cb8a5206bc7bac
r=20b157c89f8336c2ad003dc047805a8f971be6de1729daff8d992dc924318bf4
s=5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2
bound=build/shared-enrollment-review-bound.json
b=daf4f50b72700d63cbf910ff1614d97d1ad9b39516cc31397239711b3eaa91ce
node bootstrap/combined-origin.mjs --shared-enrollment --model "$model" "$m" "$bound"
node bootstrap/testnet-ledger.mjs --combined-browser-bound "$bound" --model "$model" "$m" "$b" "$image"
node tests/combined-inventory.mjs --shared-enrollment
node tests/reviewed-replay.mjs "$model" "$m" "$image" "$i" "$r" --team build/shared-enrollment.json "$s" ../../docs/evidence/shared-enrollment-review-request.json
node bootstrap/package-slot.mjs build/shared-enrollment-review-slot --model "$model" "$m" "$image" "$i" "$r"
(cd build/shared-enrollment-review-slot && sha256sum -c SHA256SUMS)
```

The isolated installation contains 8,172,300 bytes. Its adapter is
bound to the specific 5c182ab6 source. The earlier adapter failed the
comparison. Both native and portable MCP agreed with GraphQL on
`blake3:847c0c3853200fdeee67fdf18242eedaef232a7d6e4bd43a9cf2fcbb0a923cda`.
Each rejected two wrong issuers and two wrong resources. Both journey
inventories passed with eight substitutions rejected. All six package
files passed checksum verification. No publisher installation was made.

### Shared worker access, provider preflight and delegation

Use the installation above, Chromium and the pinned tools on PATH. Set
the three directories to the dispatch-model roots for #8 (61fe41a),
#34 (cba173e) and #38 (132f0f2).

```sh
export PRISM_DISPOSABLE_IMAGE_SHA256=e24d805dc48d7cbecf7556a88c5885ac3d7fe326a3b99eec96cb8a5206bc7bac
node --max-old-space-size=4000 tests/founding-access-review.mjs --retained build/founding-shared-enrollment.json --revision
node tests/provider-demand.mjs --shared-enrollment --smoke
node --max-old-space-size=4000 tests/agent-handoff-demand.mjs --shared-enrollment "$runtime" "$release" "$stable"
```

[Disposable access evidence](founding-shared-enrollment.json) covers
62 responses, three restarts and 12 member transition checks with no
off-ledger responses. A separate contributor resumed a sealed edit after
restart. A wrong key failed. The provider smoke run on review.test recorded
11 responses and J-30 digest
`5d924eba7825e7ba8e545678c3e42d7c1a9111440878bf3d457dce0510169c85`.
It reached the first five J-32 steps. Human sign-in and verified linking
remain open.

J-29 independently reproduced the 8,174,872-byte SDK successor
`bfc5ab5c6f8b0cf91c52dff058462f1a25e6df69baebb441ea2b03cf591f6ead`.
The agent saved 29 private records in 36 responses. Fourteen substitutions
and twelve changed plans failed. Fresh readback checked five files and 28
parts in 38 responses. The maintainer rechecked eight responses without
publisher writes. The 1.51.0 receiver verified 389 of 392 posts, with rows
`b42c6e238060942c49266e384fb8b77d9ba25ac405f5c0f0acb25ea48c770725`.
Runtime capabilities, standards witness and capability transcript failed
at positions 100, 174 and 175. No inventory, queue change or submission
resulted. The last command exits unsuccessfully and J-29 remains open.

### Project a reviewed candidate without editing the browser fixtures

From build/dispatch-model, use an independently reproduced source image
and an empty output directory. Pass the expected digests separately from
the files. The values below exercise the 7199852d development control.
They do not attest a release or a completed browser run.

```sh
set -e
seed=build/shared-interactions.json
s=7199852d9fb6b197acc9ac00bf8b8a3db9a66ca0572744880a625d6179a3b7c2
model=tests/combined-review-origin.json
m=ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04
b=79b36652fb51a9d93fe317722b89ce4bc6dad20dfe3aa96e1241c999a380ebf4
i=c47087a72e27c1c01e5f57c9874e4bd96c84294f13d8c913ce0ec07c407f52d9
r=ddd09b4ee06864cc217effe164816246c89ddfa8a3cb3fb272f5143b3cbb04cc
out=$(mktemp -d build/browser-review-XXXXXXXX)
image=$out/isolated.json
node bootstrap/combined-origin.mjs --candidate "$seed" "$s" --model "$model" "$m" "$out/bound.json"
node bootstrap/testnet-ledger.mjs --combined-browser-bound "$out/bound.json" --model "$model" "$m" "$b" "$image"
node tests/team-origin.mjs --candidate "$seed" "$s" "$image" "$i" "$r"
node bootstrap/package-slot.mjs "$out/slot" --model "$model" "$m" "$image" "$i" "$r"
(cd "$out/slot" && sha256sum -c SHA256SUMS)
node tests/reviewed-replay.mjs "$model" "$m" "$image" "$i" "$r" --team "$seed" "$s" "$out/slot/publisher-installation-request.json"
```

For a new candidate, compare both build outputs with an independent
reproduction before reusing their digests. To inspect the unsigned
request and its digest without creating a slot, omit the last argument
to package-slot.mjs. The slot uses review.test and keeps stable unchanged.

The source adapter c12c6b4a and isolated adapter 4fc921c1 form a reviewed
pair. Replacing just the changed recovery section in the isolated adapter
with its prior bytes reproduced 125ad1ef. An unknown source or a different
isolated adapter fails before execution. All 37 served journeys matched
the reviewed graph with only the J-23 client origin adjusted. Both engines
opened the same source through MCP and GraphQL, and each refused two
wrong issuers and two wrong resources. All six package checksums matched.
The control checks also refused eight input substitutions, one changed
source adapter and four altered journey inventories on each of the
7199852d, 5c182ab6 and ae4a084b source generations.

### Provider checks by candidate digest

The provider runner, J-23 inventory comparison, installation and TLS
transport share the same reviewed source and isolated digest pairs in
verifier/combined-origin.mjs. Use the source digest, never the projected
digest, as the candidate. A new release requires a reviewed pair there.

After the preceding control, with CHROMIUM set to the browser executable,
use a fresh path under build for the reviewed projection.

```sh
cp -n "$image" build/publisher-interactions-review.json
node tests/provider-demand-review.mjs
node tests/combined-inventory.mjs --candidate "$s"
node tests/provider-demand.mjs --candidate "$s" --smoke
```

Two fresh installations confirmed the image, ledger and provider policy.
Chromium completed J-30 across a restart and observed the first five
J-32 steps with ten ledger responses each time. Both workspaces retired.
All eight inventory changes were refused. An unknown source digest,
a projection used as a source, a conflicting installation and the wrong
TLS origin failed. Holder sign-in and verified linking still require the
attended run on the selected installation.

### Independent review of the self-test build

Use the preceding projection commands with the following input and
independently reproduced digests for the self-test development build.

```sh
seed=build/self-test.json
s=9962ec634cb747c63e9e30b658c590a4847de560fab97357cca82ce80109898f
b=4e3fb647459b542fc812e99b44719c1bfbdbee69b0fc4ebdd81849a265f586c0
i=1dd64480be4487c779a5d345300a41eca32dd55506b028f63258f3ef864ac27c
r=6f2a2f535a145dde4f0082e0dc770032b77b99dc3846cd06ae8e61f08ee3f3d9
```

Both digests for the bound image and the isolated installation matched
the independent assembler. The adapter pair stayed c12c6b4a and 4fc921c1.
The 37 journey definitions matched. All 13 substitutions and eight
inventory mutations failed. Use the isolated output as follows.

```sh
cp -n "$image" build/publisher-self-test-review.json
node tests/provider-demand-review.mjs
node tests/combined-inventory.mjs --candidate "$s"
node tests/provider-demand.mjs --candidate "$s" --smoke
```

Chromium verified J-30 across restart and the first five steps of J-32
on the isolated ledger. The workspace retired. The holder sign-in and
verified link are still outstanding on the release candidate.

### Delegated rebuild on the self-test installation

The operator reference uses the independently assembled kernel and
successor from #8 at 2d7e2602. The agent receives only its own delegated
authority. Run on a combined #8 and #27 checkout from build/dispatch-model
with dependencies installed in that directory, the self-test seed and
its isolated projection from the previous section. Set CHROMIUM to the
browser executable. The SDK child has restricted file access.

```sh
s=9962ec634cb747c63e9e30b658c590a4847de560fab97357cca82ce80109898f
node tests/agent-handoff-demand.mjs --candidate "$s" "$PWD"
```

The initial rehearsal used #8 at 0b60a8db combined with #27 at 70ffa2e6
and these agent-runner changes. Enrollment checked 64 ledger responses,
three restarts and 12 member transitions. The maintainer granted an agent
with a distinct key contributor access. Its SDK rebuilt all 8,231,137
bytes of 8b086403f31d81aef33e072df5f35eb9e6c7c863d5f732917288aeffeb49af4f.
Fourteen substitutions and twelve changed plans failed. The agent saved
30 private records across 37 responses. Revocation survived a restart
and the next agent write returned 401. A fresh reader checked five files
and 29 parts over 40 ledger responses. The maintainer rechecked six
responses. No publisher request was submitted.

A projected image used as a source, an installation with only provider
review and a conflicting installation digest all failed before enrollment.
The private handoff does not attest release acceptance. J-29 still needs
the receiver run on the final distribution.

### Unsigned runtime declaration on the review origin

Use the candidate projection sequence above with the new unsigned
development image. The independently supplied seed and output pins are

```sh
seed=build/unsigned.json
s=b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909
b=8a92c81526216b4a44412467029d6429090db2d47ce827a1896ba35c2facf5fd
i=23d751bf8682ea08c27addd5c99c495da0ead7de5768191c6ff2738cefb81294
r=fac5ef1a9468dc02778ebc11bc00219ecd7d8fc00ca684eb448fecf781ca4cce
```

Both native and portable MCP matched GraphQL on all eleven replay checks,
including runtime.accepted. The two changed issuers each failed only the
issuer binding. Both incorrect resources were refused. Earlier images
still require the negative runtime result. The inventory and adapter
checks passed, including thirteen refused substitutions. All six package
files matched their checksums.

```sh
cp -n "$image" build/publisher-unsigned-review.json
node tests/provider-demand-review.mjs
node tests/combined-inventory.mjs --candidate "$s"
node tests/provider-demand.mjs --candidate "$s" --smoke
```

Chromium completed J-30 across restart and observed the first five
J-32 steps. The temporary installation was retired. No human sign-in
or verified link is claimed. The declared build still requires final
conformance evidence and its own release checks.

## Declared 1.52.0 browser inventory and agent readback

[Browser results](browser-declared.json) cover all 158 controls on
the original b65ab7b1 distribution. The ten isolated suites passed.
The session diagnostic passed 36 of 37. Independent review observed
32 and exited with status 1 for the other five. J-24 lacks deployment,
J-28 live authorization, J-29 staging receipts, J-32 a verified provider
link and J-33 a real assistant reconnection. No live release is claimed.

J-27 retains the reviewed graph label. The current edge evaluates
`versionAllows` with the operator policy from the release model.
Only 1.51.1 was a patch from 1.51.0. The verifier rejected a reported
minor upgrade as a patch and a missing operator rule, in addition to
the seven existing inventory mutations.

On the separate disposable installation 23d751bf, enrollment persisted
through three restarts. The delegated SDK reproduced the independently
assembled 8,231,128 bytes (SHA-256
`98ab664e70cdbe2644fef25b11aa4253685149b1711d2c3987eb11434a84c7e1`).
Fourteen substitutions and twelve changed plans failed. The agent
wrote 30 private records and received HTTP 401 after revocation and
restart. Readback recovered five files from 29 parts and checked 40
ledger responses. The retained member session checked six more.
The projected digest and a provider-only input both failed selection.

Use the inputs above, Node 22.23.2 and Chromium 141.0.7390.37.
Set CHROMIUM to its executable. Run from build/dispatch-model.

```sh
export PRISM_REVIEW_IMAGE=unsigned
node tests/reviewed-browser.mjs
node tests/browser-inventory-review.mjs --diagnostic
node tests/agent-handoff-demand.mjs --candidate "$s" "$PWD"
```

Run `node tests/browser-inventory-review.mjs` without the diagnostic
flag to verify that incomplete outcomes still fail.

## Peer identity and archived handoff on the declared runtime

Use the unsigned candidate and review.test files above. These commands
used Node 24.22.3 and Chromium 156.0.8078.79 from build/dispatch-model.
Keep the two raw peer reports private. Only the graph transition and
aggregate checks are recorded here.

```sh
s=b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909
export PRISM_DISPOSABLE_IMAGE_SHA256=23d751bf8682ea08c27addd5c99c495da0ead7de5768191c6ff2738cefb81294
node tests/combined-inventory.mjs --candidate "$s"
node tests/cross-os-identity.mjs --measurements --personal --graph --approval --durable \
  --bundle build/unsigned.json --evidence build/peer-unsigned.json
node tests/combined-peer-review.mjs --declared-runtime
node tests/cross-os-identity.mjs --measurements --personal --graph --approval --durable \
  --bundle build/publisher-unsigned-review.json --combined-live-origin --evidence build/peer-installed-unsigned.json
node tests/combined-peer-review.mjs --declared-runtime-origin
node tests/retained-identity.mjs "$PWD" --browser-checks --all-probes --candidate "$s"
node --max-old-space-size=4000 tests/agent-handoff-demand.mjs --candidate "$s" "$PWD" "$release" "$stable"
```

Both inventories passed and eight substitutions failed. On both images
the active session covered 35 of 37 journeys with 26 probes. The revoked
session covered 33 with 25 probes. SQLite reopen checks compared 6, 9
and 15 entries. The [J-24 transition](peer-declared-promotion.json)
matched in all four sessions. Substituting a different promotion target
failed the comparison in both modes. The retained member on the isolated
installation passed 26 public probes after restart.

For the last command use the bbed29a9 runtime with release and stable
directories from #34 and #38 (b6a9e0fb and 132f0f27). Private J-29 readback
recovered five files from 29 parts with 41 ledger responses. The member
rechecked six responses. The archived receiver verified 392 of 394 posts
for the 8,231,128-byte 98ab664e successor, including 217 bundle parts.
It rejected the pending witness and transcript at positions 175 and 176.
The accepted rows hash to
`15bf13a8082a43ee3023db6603b11dede7273764043a67ee7a2517eab2c5506e`.
The command exited 1 with a null inventory, unchanged queue and no
submission. The [measured pair on #34](https://github.com/afflom/prism-console/blob/f2a19d7d/docs/evidence/release-evidence.md#checks-on-497f1c97)
belongs to a different distribution and cannot be reused here.

Two recorded J-14 sessions verified the same subject and peer with four
authority reads each. Between them a revoked peer and a corrupted signature
each failed after three reads. Both clean sessions captured all three clicks.
The isolated J-14 review rejected four altered outcomes and left 36 other
journeys incomplete.

## Two-account capture and assistant handoff on one installation

Keep the active publisher installation, ledger and Chromium version
the same across J-28, J-32 and J-33. Retain the private export outside
the repository. Do not combine receipts from separately started disposable
workspaces, even when their image digest is identical.

For [J-28](#j-28-multi-account-capture), finish the first account's
authenticated `who_am_i` and `execute_graphql` summary calls in order
before switching accounts. Repeat on the second bearer. Both MCP steps
remain incomplete until two distinct subjects have completed matching
pairs. In the private facts, set first and second to the SHA-256 of each
exact UTF-8 identity URI, in completion order. Use the same order for
bearerSubjects. The recorder exports response digests and subject hashes
for both pairs. Bearer values and bearer fingerprints stay out of the
evidence. The reviewer checks both summary digests against the installed
snapshot and compares the account hashes to the independent facts.

In the separate clean readback session, repeat both authenticated
identity and summary calls in the same account order. Supply that session's
recorder as readbackRec. It must capture its own responses from the
same ledger. A repeated authorization click is unnecessary. The intercepted
test refused to seal a one-account readback. The reviewer also rejected
missing, truncated, reordered, unobserved or copied action traces.

Before creating any private drafts, use the [retained J-33 runner](mcp-delegation.md)
with the same active package, installation export, trusted authorization
key and member profile. The unrelated test account must be distinct from
both the owner and assistant. Reconnect before revoking the grant, then
confirm the denial after another connection. Save a separate private
review directory for each journey and combine the indexes using
`PRISM_BROWSER_REVIEW_PARTS` as described above.

Disconnected verification on Node 24.22.3 and Chromium 156 used the
declared projection, the f200541f bridge fixture and the 132f0f27 stable
verifier. Run from build/dispatch-model with the model paths set.

```sh
node tests/browser-step-capture.mjs --candidate b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909
node --max-old-space-size=3000 tests/browser-hosted-review.mjs "$BRIDGE_MODEL" "$STABLE_MODEL"
```

Intercepted Chromium rejected one account on two tokens, two subjects
on the same token and a summary sent before identity verification.
The synthetic review refused 454 altered cases, including a substituted
first account with matching substituted facts. Neither exercise provides
live ChatGPT authorization or a publisher assistant session.

## Paired MCP and browser results on the declared runtime

The [machine report](machine-declared.json) and [browser report](browser-declared.json)
use the same unsigned b65ab7b1 input. This is the subject before
attachment of the measured evidence pair. These fixture results cannot
establish a hosted release.

The native and portable engines agreed on 49 MCP journeys in 98
observations. The run covered all 33 tools, 22 resources and five prompts
in 649 requests across 99 sessions. The verifier refused 25 mutations
and accepted one explicitly reviewed removal as a control. MJ-48 on this
exact image still requires the two standards findings. A false success
and the obsolete runtime failures were both rejected after recomputing
the observation digest. The same raw replay produced identical summaries
with the #27 verifier and the combined #27 and #34 verifier.

The union covers 85 unique IDs because MJ-38 is shared. Ten of 36
browser and MCP action comparisons retained the documented differences
in account and admission responses. Six mismatched report pairs failed.
The #34 release check refused the five incomplete browser outcomes, a
relabeled fixture and 19 altered pairs. Use Node 22.23.2, Chromium
141.0.7390.37 and the same CHROMIUM setting as the browser run.
From build/dispatch-model run

```sh
export PRISM_REVIEW_IMAGE=unsigned
node --max-old-space-size=1900 tests/machine-journeys.mjs --bundle build/unsigned.json
node tests/paired-journeys.mjs
node "$EVIDENCE/tests/release-journeys.mjs" build/unsigned.json ../../docs/evidence/browser-declared.json ../../docs/evidence/machine-declared.json
```

The first command writes a fresh local report using disposable identities.
The last two check the recorded summary pair. EVIDENCE is the absolute
dispatch-model directory on #34 at 6df03c22. Keep the raw reports private.

### Detached release comparison on the operator successor

On Node 24.22.3 run from build/dispatch-model with STABLE pointing to
the #38 dispatch-model directory at 3083d01e and its measured-runtime.json
under build. Use the unsigned.json and publisher-unsigned-review.json pair
from the b65ab7b1 projection run.

```sh
node tests/browser-detached.mjs "$PWD" "$STABLE"
```

The test rebuilds the operator successor independently and constructs
ordered chunk manifests from the browser verifier's file partitions.
It checks the measured archive against #38's split signer report and
compares both plans to the four accepted proposal sizes.

| Input SHA-256 prefix | Inline rows | Detached archive bytes | Detached archive SHA-256 |
| --- | ---: | ---: | --- |
| 497f1c97 | 395 | 2,098,541 | fb382bdc4da5565f6d5fd1b7d3938fa6f217017bc07acb5bd736037ba78c3b24 |
| 98ab664e | 394 | 2,098,697 | a27b7908fce95442b8a60ee0ab4198be4b18191ca87a9180b19d9eef11649aa9 |

Both layouts have 176 asset chunks. Removing nine required models leaves
60, 60 and 47 supporting rows. The final 67 rows comprise 56 archive
chunks, nine models, one index and one head. This projects the layout
only. Each signature and receipt must bind its own bytes. Replacing the
pending evidence documents changes the inputs and requires a fresh plan.

### J-29 submit control on the pending successor

Run on the same pair as the detached comparison with Chromium 156.0.8078.79
and Node 24.22.3 from build/dispatch-model.

```sh
export CHROMIUM=/usr/bin/chromium
export PRISM_DISPOSABLE_IMAGE_SHA256=23d751bf8682ea08c27addd5c99c495da0ead7de5768191c6ff2738cefb81294
node --max-old-space-size=4000 tests/agent-handoff-demand.mjs --candidate b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909 "$PWD"
```

The delegated SDK saved 30 private records. The independent build matched
98ab664e, with 14 substitutions and 12 altered plans refused. After restart,
Chromium reproduced five files from 29 parts and confirmed the review
subject. Clicking **Sign & Submit to SCM** returned “Independent verification
pending. No assets were staged.” The recorder checked 77 ledger responses
through the refusal. No staging, countersign or graph submission request
was observed after the click. No submission receipt exists. The first
missing write is stageReleaseArtifact. This run used disposable custody
on loopback and leaves J-29 incomplete.

### J-24 graph promotion on the same disposable projection

Use the Node, Chromium and image settings of the J-29 submit control above.
The focused option runs J-24 in a new approved workspace and reports
lifecycleResponsesChecked as null. Omit the option to run the separate
named Testnet lifecycle first.

```sh
node tests/slot-preview.mjs --self-test
node --max-old-space-size=3600 tests/slot-preview.mjs --preview-only "$PWD"
```

The 23d751bf contributor signed upsert_concern and record_otel_signal.
The signed payload and the promoted queue row after restart contained no
staged artifacts. A distinct maintainer saw the valid preview return 200,
with 503, 404 and 503 for the negative cases. After approval and promotion
the preview returned 404. A clean session matched the promoted revision
without DHT fallback. Stable remained on 1.51.0 with unchanged manifest
and index digests. The verifier rejected six altered reports. The preflight
also rejected seven origin cases and four broken promotion links.

The observation covers one journey on an isolated projection. Its report
leaves 36 incomplete and releaseReady false. A detached release still
needs an admitted candidate with the signed index, models, archive and
head before its preview and causal readback can be tested. This run
does not change the independent b65ab7b1 inventory.

### Paired SDK archive

Use [#34 at 5df6efd9](https://github.com/afflom/prism-console/blob/5df6efd9/docs/evidence/release-evidence.md#sdk-successor-on-the-declared-runtime)
to produce measured-successor.json with the recorded pair. Supply its
dispatch-model directory as EVIDENCE alongside the STABLE directory above.

```sh
node tests/browser-detached.mjs "$PWD" "$STABLE" "$EVIDENCE"
```

The independent build starts with 98ab664e. Replacing just the witness
and transcript reproduces all 8,260,174 bytes of
`5b1bcc27350618a19c14a0ae49439598f4f4b9989a8742de3be801a0679f2a70`.
Its detached archive is
`fcd9b040bf43a7eee8b81dc18650f5ea3ef5fca9b51765f91e15b695b4eb5a90`.
That archive has the same 2,098,697 bytes in length as a27b7908 but
different contents. The inline plan grows to 395 rows. The detached
groups still contain 60, 60, 47 and 67 rows. This comparison leaves the
saved private draft and its pending review unchanged.

### J-29 version selection and signed parent checkpoint

Use Node 24.22.3 with the J-29 image settings above and STABLE pointing
to the #38 dispatch-model directory at 299c4348.

```sh
node --max-old-space-size=3900 tests/handoff-version.mjs
node tests/handoff-checkpoint.mjs "$STABLE/../../docs/evidence/promoted-151.json"
```

A fresh disposable publisher and the same slot after restart both report
1.52.0 at daafc388. The 52 declared edits have no source version setter.
A matching targetVersion passes on both engines. Both produce a handoff
target of 1.52.0, which compares equal to the workspace version. Each
engine refused five alternatives before producing an upload or finish.

| Request | Refusal |
| --- | --- |
| targetVersion 1.53.0 | VERSION_MISMATCH |
| context.version or context.targetVersion | UNSUPPORTED_WORKSPACE_FIELD |
| setVersion | UNSUPPORTED_EDIT |
| setProjection on compiler.handoff | PROTECTED_COMPOSITION |

The second test uses an ephemeral maintainer on loopback and the ledger
checkpoint predicate from the installed kernel bundle manifest. The
two fields come from the pinned 1.51.0 promotion record at daafc388.
An independently signed stale revision failed with HTTP 400 and
“Bad checkpoint”, leaving the workspace unchanged. The valid checkpoint
went through submitGraphDelta. A new query before and after restart
returned 1.51.0 at daafc388 and an empty release queue. The installation
and ledger headers remained pinned. No response was substituted.

This restores only the parent version and revision in a new disposable
ledger. It does not import the live directory, recreate the full parent
state or change which image the publisher serves.

#### Browser comparison after restoring the parent fields

With the same STABLE and Chromium settings, compare the original J-29
submit control with the following run.

```sh
node --max-old-space-size=4000 tests/agent-handoff-demand.mjs \
  --parent-checkpoint "$STABLE/../../docs/evidence/promoted-151.json" \
  --candidate b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909 "$PWD"
```

After enrollment and restart the actual SDK target compared newer than
the restored workspace using the emitted comparator. Both runs reproduced
98ab664e, rejected 14 substitutions and 12 altered plans, saved 30 private
records and read five files in 29 parts after restart. Each browser checked
76 ledger responses. Without the checkpoint, prism_verify_testnet reported
specVersion 1.52.0, allPassed and userAdmissible, then submission refused
pending independent verification. With the checkpoint the same tool
returned none of those three fields in result.structuredContent. The UI
reported “Testnet rejected the graph or returned incomplete evidence.”
Neither run staged, countersigned or submitted the draft. A newer target
alone cannot complete J-29.

The full J-24 run also passed on 23d751bf with the default lifecycle
enabled. It checked 200 lifecycle responses, then reproduced the focused
preview and readback results above with all six alterations refused.

### Revision replay on the common publisher image

Start with build/common-host.json from #34 at 9296e8a7. The exact input
is f8d4d399fcce4eac50bd287684a39cf401312b4326b91472d85e2d0cc7ad97f6.
From build/dispatch-model, set RELEASE to #34's dispatch-model directory
and PARENT to #38's docs/evidence/promoted-151.json. Run with Node 22.23.2.

```sh
node bootstrap/common-replay.mjs
node tests/replay-rebuild.mjs
node tests/common-replay.mjs "$RELEASE" "$PARENT"
```

The compiler first builds the new guard using the prior policy. Only
the new compiler consumes the new policy. The generated image is
8,235,917 bytes with SHA-256
d5bd759330a81aade018c8e9fc83ed068838cc0bb89690ab40e0c18742180c01
and kernel 58e069d129e75d078ff51cd431aa2ad3d018e27b1a6e34564b483573464aeefa.
Replay reads only the private publisher directory at the declared
snapshot address and exact /proposals.json path. No IPNS resolution is
performed. The test rejects a different address, both path substitutions,
absent directory, an altered signature input and a delegated grant.

The disposable materialized worker used a private SQLite ledger and
signed maintainer checkpoint. It refused a stale revision and restored
1.51.0 after restart. The four chunk policy edits produced
f43589e531150b41273e8dda4e2fee7413e94595dab800cee11f10ee134023bd.
The revision matched the reference and was user admissible. Release
readiness remained false. This machine test does not exercise the
browser button, independent staging, public OAuth or SCM approval.

#### Chromium submit control on the replay image

Run the previous common-replay test with `--button` after the two paths
and CHROMIUM set to the browser executable. The ordinary run also saves
build/replay-successor.json after checking its SHA-256.

On Node 22.23.2 and Chromium 156.0.8078.79, a fresh synthetic maintainer
profile supplied the private draft key. The plan stored 29 parts and a
header. Chromium reproduced the build from the reopened SQLite ledger
and clicked **Sign & Submit to SCM**. The real Testnet response reported
1.52.0, allPassed and userAdmissible true, and 52 defects caught. The
page reported “Independent verification pending. No assets were staged.”
There were zero staging, countersign or graph submission requests.

This is the negative control before independent staging. It uses an
ephemeral direct maintainer in an isolated materialized worker. It
does not prove delegated upload, publisher approval or a signed release.

### Browser inventory across the replay change

| Chromium 156.0.8078.79, Node 22.23.2 | Suites passed | Observed | Incomplete | Negative controls |
| --- | ---: | ---: | ---: | ---: |
| [Common publisher image](browser-common-host.json) | 10 | 32 | 5 | 9 |
| [Checkpoint replay image](browser-common-replay.json) | 10 | 32 | 5 | 9 |

Use the exact builds above. From build/dispatch-model set CHROMIUM to the
executable and run each inventory independently.

```sh
for image in common-host common-replay
do
  PRISM_REVIEW_IMAGE="$image" node tests/reviewed-browser.mjs &&
    PRISM_REVIEW_IMAGE="$image" node tests/browser-inventory-review.mjs --diagnostic
done
```

Both runs used the fixture ledger. Both still lack the full outcomes
for J-24, J-28, J-29, J-32 and J-33. The checkpoint control above does
not replace an end-to-end publisher journey. Without the diagnostic flag
the incomplete inventories return a failure status.

### Observed release signal on the checkpointed draft

Use RELEASE at #34 8d4923f1 or later for the capability and staging
verifiers. Set PARENT to the same promoted-151.json as the replay control.
Run from build/dispatch-model using the d5bd7593 build above.

```sh
node bootstrap/common-signal.mjs "$RELEASE"
node tests/replay-rebuild.mjs --signal
node tests/common-replay.mjs "$RELEASE" "$PARENT" --signal
```

The new installation is build/common-signal.json (8,244,668 bytes,
SHA-256 ed65d835c5444ce2c6c062d227f0660dd588b8718963f9818d02f1cf68037501).
Its four-edit build/signal-successor.json has SHA-256
80a3fba7351298a8776130345d8ae9c9a9fa6cd0dc178cf41dc8bca1517d3c5f.
The signed parent checkpoint survived restart. The revision matched and
caught all 52 defects. The release flag stayed false.

The previous Chromium run attached f66efd34 and sent 395 artifact rows
for preparation. The sole contradiction was
UNOBSERVED_OR_ANTIPATTERN_CLASS_FORBIDDEN. The old signal omitted three
fields. The new projection compares the signed transcript with the
advertised capabilities and the compiled check definitions, requires
successful positive and negative observations and the SDK controls,
and matches the revision CloudEvent to the observer model, OTel
verification and measured revision fields. It feeds the existing
prepared-statement comparison. No admission rule changes.

For the staging control, copy the raw successor into RELEASE/build and
generate its private observations there before running with --staging.
The test uses the materialized worker with a local installation manifest,
a separate ephemeral review key and the Testnet-only reviewer. It cannot
supply a hosted installation or stable approval. Without --signal, the
test expects the original 395-row refusal. With --signal it requires
submission. Without --staging, --button requires the independent review
hold before any staging request.

### Paired machine runs on common-host and common-replay

The two machine summaries alongside their browser inventories use
the f8d4d399 and d5bd7593 inputs respectively. Each retained 49 IDs per
engine, 36 shared action comparisons and six sweep requests. The
reviewer rejected 26 altered reports per input. MJ-48 on these declared
runtimes requires the two partial-standard refusals and exact counts
of 36 standards, 42 ranks and 22 closure gates. The replay run finished
under an older verifier which expected authoring failures. Rechecking
its unchanged raw report with the new digest-specific rule passed.

Both fixture pairs cover 85 distinct IDs. J-24, J-28, J-29, J-32 and
J-33 remain incomplete. The review rejects relabeling a fixture ledger
as publisher evidence.

### Provider transport check

Use the same reviewed `--image` for provider preparation and use. The
hosted runner checks the account page and MCP response headers before
enrollment. For a supplied origin, `--preflight --origin "$ORIGIN"
--image "$IMAGE" --candidate "$DIGEST" --ledger "$LEDGER"` runs the
check without credentials. For the temporary TLS listener the check
runs automatically through its pinned connection, which accepts only
GET / and POST /mcp. An isolated HTTPS transport test exercised both
paths and refused four method or origin changes. This check supplies
no provider login or publisher receipt.

### Reviewing a staged successor on the signed 1.51.0 parent

On ed65d835 all ten browser suites ran. The inventory still leaves five
journeys incomplete. With the isolated reviewer, Chromium reproduced the
draft, received attachment 7408e923 and staged 396 artifacts. Graph
preparation returned no contradictions. The browser refused to sign
because the restored parent version differed from the installed version.

```sh
node bootstrap/common-parent.mjs
node tests/checkpoint-parent.mjs
node tests/common-replay.mjs "$RELEASE" "$PARENT" --checkpoint
```

The new compiler binds the 1.51.0 revision daafc388 and target 1.52.0
in both review and readback. It retains the authenticated receipt,
fresh head and statement checks. Eight parent and target alterations
were refused. The image SHA-256 is daad11ddc2f610a29ad5a5e14d082f3ef892b5777837dbcf095eaa9638c7e0c2.
The signed checkpoint replay reproduced the four-edit successor
e74acbe89dddfbf19cce04747372356ac274e6a746294095d601d2a261107895 and caught 52 of 52 defects.
Use --staging as well to run the separate disposable signing and cold
queue check after measuring parent-successor in #34. No live submission
or activation is implied.

### Common signal machine replay

The independent common-signal fixture run 94d65ee0dcf5486f matched all
49 machine journeys in native and portable execution. The attached
machine-common-signal.json records 36 shared-action comparisons and
six sweep calls. Rechecking the same bytes with browser-common-signal.json
identified 85 distinct journeys. J-24, J-28, J-29, J-32 and J-33 still
lack complete browser observations. The reviewer refused six inconsistent
summary pairs, nineteen altered evidence pairs and a relabeled fixture.
No publisher or live identity claim follows from this run.

### Browser inventory transport for the 1.52 receiver

The restored checkpoint reached submission on daad11dd after staging
396 records. The receiver refused the full list at the 85 KB payload
limit. The compact signer keeps every row in the browser review. It
stages a canonical document containing the ordered UUIDs, digest of the
complete rows, kernel hash and bundle digest. The signed proposal carries
the head, index, nine required models and first bundle part. Review checks
the index digest and selection again before checking the full receipt.

Use the #34 checkpoint-mcp-browser.json as build/bound-browser.json.

```sh
node bootstrap/common-inventory.mjs
node tests/compact-signing.mjs
```

The pinned output is f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90
(8,262,056 bytes). The emitted comparison reached the independent receipt
gate on the expected twelve rows and refused ten changes before it,
including missing and reordered UUIDs. Four edits produced
b49e4ad42f19bc89592e61a5713138e23364fb35c174c02be70caad28fa61a03
with 52 of 52 planted defects caught. The comparison test does not sign
or establish that the receiver accepted a submission.

### Signed browser submission replay on the isolated gateway

Chromium 156.0.8078.79 and Node 22.23.2 ran the following with the
#34 dispatch-model directory and #38 docs/evidence/promoted-151.json.
Use the successor measurements from #34 for the selected command.

```sh
node tests/common-replay.mjs "$RELEASE" "$PARENT" --bound --staging
node tests/common-replay.mjs "$RELEASE" "$PARENT" --compact --staging
```

* 07fe94c2 reviewed e285aa56. All 397 rows prepared without a
  contradiction. The receiver refused 440,319 signed payload bytes
  at the 85 KB gate. A cold read showed an empty queue and the original
  private draft. The independent ten-suite browser run on 07fe94c2
  recorded 32 of 37, with J-24, J-28, J-29, J-32 and J-33 incomplete.
* f2d080a8 reviewed ce7fcacd after the same four edits and restored
  1.51.0 checkpoint. The attachment returned HTTP 200. The reviewer
  verified 397 full staging receipts with the head first, then verified
  the separate 33,273-byte index and twelve inline rows. Missing and
  reordered records failed. The signed payload was 15,481 bytes.
  After submission the gateway restarted and returned one ready_to_sign
  proposal matching the receipt, proposer, revision, target and release
  digest. The submitted draft was absent. No countersignature was requested.

These are disposable fixture identities on a local database. This
exercise supplies neither a hosted browser recording nor approval.

### J-24 on the compact browser's signed gateway

Use the command in #34's release-evidence.md with --preview-root pointing
to this dispatch-model directory. The HTTPS page and static checks use
the same installed gateway at its pinned origin. The public stable observer
runs outside the network-disabled worker. Only the manifest and index
are read there.

On f2d080a8, Chromium 156 signed a graph-only concern without staging
assets. A distinct disposable maintainer read the preview, approved and
promoted the proposal on the isolated ledger. The obsolete preview returned
404. A new browser session verified the causal read after gateway restart.
Stable stayed on 1.51.0 with unchanged manifest and index. Six altered
observations were refused. The separate preflight rejected seven origins
and four broken links. This isolated run does not fill the hosted inventory.

### J-29 through the verified package

```sh
node --max-old-space-size=3000 tests/common-replay.mjs "$RELEASE" "$PARENT" --package
```

This test uses the #34 package, signed handoff and private database.
It checks selection withdrawal, recovery bytes and a fresh gateway
mount before restoring the checkpoint. The browser sends the actual
agent upload requests and reviews the draft after restart. The verifier
receives separate action and cold readback evidence and the full
head-first signed inventory. The index is verified separately.

An initial concurrent run lost its Chromium process under memory pressure.
Running separately with Node 22.23.2 and Chromium 156 verified all five
steps on f2d080a8 with successor ce7fcacd. The action recorded 917 ledger
responses and the new session recorded two. The single ready_to_sign
row matched the submission receipt and the submitted draft was absent.
Raw receipts and keys stayed private. This disposable run is separate
from the hosted installation needed for final evidence.

The attached machine-bound-browser.json covers the earlier 07fe94c2
fixture only. The independent verifier accepted 49 journeys on both
engines, 36 shared-action comparisons with the known differences, and six
sweep calls. It rejected 25 altered reports. Pair review with the earlier
browser inventory still reports five incomplete journeys.

### Compact inventory browser fixture

```sh
export PRISM_REVIEW_IMAGE=inventory-browser
node tests/reviewed-browser.mjs
node tests/browser-inventory-review.mjs --diagnostic
```

[Browser inventory](browser-inventory-browser.json) records the ten
suites on f2d080a8 with Node 22.23.2 and Chromium 156.0.8078.79.
Navigation and handoff were rerun individually after timeouts under
load. The review counted 32 of 37, rejected nine altered reports and
recorded 137 probe rejections. The handoff correctly stopped before
asset staging in the absence of independent verification. J-24,
J-28, J-29, J-32 and J-33 remain incomplete on this fixture. Separate
disposable publisher sessions cannot fill those rows.

### Signed navigation on the shared package

From the #34 dispatch-model directory with Node 22.23.2 and Chromium
156.0.8078.79, set JOURNEYS to this branch’s dispatch-model directory.

```sh
node --max-old-space-size=3400 tests/common-package.mjs \
  --bundle build/inventory-browser.json --navigation-root "$JOURNEYS"
```

On e5be4969 the signed gateway passed all 15 navigation journeys in two
fresh contexts each. The browser used the verified origin and rejected
responses missing either installation or ledger pin. A second review
with a different OAuth key digest failed J-25. The public key set is
checked against the signed request, with wire bytes retained for the
response digest and ETag. J-23 compares discovery and client metadata
after rebinding the modeled origin. Installations without that binding
still require the image's namespace keys and metadata.

The first runs exposed three transport issues. J-23 received 503 for
retired registration. J-09 could not install the service worker with
no-cache shell responses. J-05 received catalog bytes that differed
from the selected asset. The corrected route passed all three checks
and the remaining navigation controls. The ten-suite fixture diagnostic
still reproduced browser-inventory-browser.json byte for byte.
This is a separate disposable installation. It contributes no rows
to a different ledger's browser or provider report.

### Combined signed submission, delegation and preview

```sh
node --max-old-space-size=3000 tests/common-replay.mjs "$RELEASE" "$PARENT" --package --with-preview
```

Use #34 e5be4969 or its unchanged package source. The run uses one
disposable package, one SQLite ledger and a fixed directory. The J-24
contributor and distinct approver must be provisioned before signing
the staging review. The first run refused an enrollment that changed
the signed directory. A second run confirmed that Studio refused
the older 1.51.0 workspace with “A successor version is required.”

The passing run verified all five J-29 steps, 917 action responses
and two cold readback responses. The single ready_to_sign proposal
matched the submission. J-33 verified 86 SDK responses on this same
ledger and zero off it. The disposable checkpoint maintainer then
signed the exact workspace version and revision read from the
selected slot before the parent rehearsal. The test checked that
the original pending proposal survived this checkpoint and restart.
It did not approve or promote the staged release.

The separate J-24 graph proposal carried no staged artifacts. After
approval and promotion inside the disposable database, the preview
returned 404. Six alterations were refused. The common browser index
verified J-24 and J-29 together, leaving 35 incomplete. The J-33 SDK
check does not replace a live assistant session. No public change or
private receipt export occurred.

### Signed private account and Studio checks

From #34 append either `--account-root "$JOURNEYS"` or
`--actor-root "$JOURNEYS"` to the common-package command above.
Both used the e5be4969 package source with f2d080a8. The browser
transport checks each installation and ledger header and blocks
external page requests. The original loopback tests retain their
disconnected fixture checks.

* Account replay verified J-21, J-27 personal SCM and J-28 personal
  launch. Blocking workers at browser launch initially caused an
  error in the sandboxed app frame. Routing the whole persistent
  context through the gateway preserved the sandbox and passed.
  The Google control only selects a provider.
* Studio replay verified J-12 with two signed contributors, J-10 with
  two independent queue reviewers and J-27 grant and stream scope.
  The ten disposable public certificates were enrolled on the isolated
  directory. Subsequent opens retain the package and SQLite ledger.
  Queue signing was exercised only with an empty filter result.
  No release signature was submitted.

Each three-row review was run separately and returned releaseReady
false. These checks cannot be summed across installations.

### Signed peer replay and 31/37 composition

`tests/replay-peer.mjs` runs `J-14-cross-os-user-interop` and
`J-13-in-prism-testnet-j01-j14` against a signed common-package
installation (`peer-inventory.json`, SHA-256
`ffe562d178a1f627a3ad20bb24015194af09de72ee5f09c3175ebf0a9d606cc9`,
built from `f2d080a8` via `bootstrap/peer-inventory.mjs`). It enrolls a
disposable `fixture-holder` account on the mounted ledger, starts three
local `cross-os-identity-endpoint.mjs` child processes via loopback HTTP
`resolve()`, runs two clean Chromium sessions (checking `J-14` clicks
and `J-13` 14/14 baseline, 40 contrast checks, and ratchet refusal on a
separate `diagPage`), and refuses four altered `J-14` outcomes plus two
tampered receipts. `tests/slot-diagnostics.mjs` gained an optional
`origin` parameter defaulting to `https://bridge.test`.

From `#34` (`common-package.mjs`), passing `--member-root`,
`--actor-root`, `--account-root`, `--navigation-root` (with `restart`
for `MJ-38`), and `--peer-root` against `build/peer-inventory.json`
verified 31/37 journeys on one signed installation with
order-independent `composeBrowserReviews` (`forward` and reversed pins
matched `4d9c29bc5193754e530e186b179e2134c4ab26013368de1f860aa6f8fc96bf64`,
0 duplicates, 6 incomplete: `J-24`, durable `J-26`, `J-29`, and the
three live holder checks; `releaseReady` false). Disposable rehearsal
only; no public change or release signature occurred.

### Signed-gateway J-28 remote MCP capture

Remote ChatGPT `POST /mcp` calls do not pass through a Playwright
browser tab. `#34` adds an optional `onExchange` tap on
`publisher/gateway.mjs` (preserved across `reopen`, buffered once for
`testnet.sock` streams, invoked only on authenticated `200` `POST /mcp`
responses with matching `x-prism-installation` and `x-prism-ledger`
headers) and forwards it through `publisher/on-demand.mjs` and
`publisher/adapter.mjs`. `#27` adds `observeExchange(request, response,
origin)` to `createSessionRecorder` in `verifier/browser-capture.mjs`,
sharing the exact same J-28 pairing logic as `handleResponse` while
enforcing both `x-prism-ledger` and `x-prism-installation` and never
exporting raw bearer tokens or subject URIs. `verifier/hosted-browser.mjs`
is unchanged so isolated rehearsals still report live ChatGPT consent
outstanding.

`tests/j28-gateway-capture.mjs` verifies remote `POST /mcp` calls over
`testnet.sock` for two distinct subjects in both action and clean
readback sessions with zero credential leakage (plus `browser-step-capture.mjs`
negative controls). On both `f2d080a8` and `ffe562d1`, the consent
script in `lib.drivers.edgeHost[2]` (`runConsentDialog`) signs an
unaudienced `Bearer uor1.` token (`{publicKeyRaw, iat}`) for
`POST /graphql`, which `checkInstallationBearer` rejects with `401` on
bound private installations, leaving `select#ksel` empty and Approve
disabled. `j28-gateway-capture.mjs` asserts that `observeView` and
`sealJourneyObservation` fail closed on `ffe562d1`.

`bootstrap/consent-inventory.mjs` rebuilds `build/consent-inventory.json`
from `ffe562d1` with `{publicKeyRaw,aud:location.origin+'/mcp',iat:...}`
in `edgeHost[2]`: SHA-256
`505676f6b7196727afaf77a95b1e2d3049370a31a2ae2d62794dd8852603620e`
(`8,262,170` bytes, unchanged kernel
`41858132d91fba971259b9de6452f3e2d67fdb9bf00f49e5ee57919f78144730`,
source
`blake3:b60a7e38c24bc3ca8cc4620e2b1b3cd8d06cd4f786e275605d1c84ef1de06e70`).
`verifier/browser-capture.mjs` (`markerInput`) also excludes the exact
pinned public `J-28` postcondition string (SHA-256
`c3ca79f7b8375e61f19a8c1d1443d2180eb5c50ab8e73f61a6d0a96ee5bc6190`) in
its top-level `postcondition` field only, mirroring `J-32` while keeping
full secret scanning across all other fields and altered postconditions.
`tests/j28-gateway-capture.mjs` passes end-to-end on `505676f6` with
`select#ksel` populated, clean readback, zero leakage, and honest
isolated reporting (`observed: []`, `37` incomplete, `releaseReady: false`).

### J-28 retained-installation holder handoff

`verifier/j28-handoff.mjs` (`deriveJ28Facts`, `createJ28Handoff`) and
`tests/j28-hosted-capture.mjs` (`attachRetainedJ28`, `--usage`, and
`--verify-part`) package the practical operator/holder handoff for the
retained installation without weakening `verifier/hosted-browser.mjs`.
`verifier/browser-capture.mjs` keeps private in-memory `who_am_i` PKCE
claims, `/oauth/authorize#ksel` query metadata, and verified
`https://accounts.google.com` `linkedIdentities` hashes
(`assurance === 'openid.oidc-core-1.0:id_token'`), exposing only the
redacted `j28Observation()` summary. `deriveJ28Facts` emits
`client: 'ChatGPT'` only when the authorize selector and all four fresh
PKCE `uor1.` bearers match `tests/chatgpt-client.json` (`client_id`,
`redirect_uris[0]`, `aud === origin+'/mcp'`, 43-char `pkce_s256`,
`sub === content.uri`) alongside explicit non-intercepted holder
confirmations, and emits `provider: 'live'` only when both distinct
subjects have distinct verified Google `providerSubjectSha256` hashes.

On a fresh operator workspace, install a forwarding `config.onExchange`
before constructing `materializedOperator`. Leave the active recorder unset
and the external route closed during initial activation. After recovery,
use the resumed `config.attach` to read and export the signed installation.
Pass the exported `receipt.json` bytes, independent installation inputs and
a fresh private output directory outside the checkout to `attachRetainedJ28`.
Set the active recorder before opening the HTTPS route. Run the operator
preflight before inviting holders. Keep the recorder and browser control
in the same process. See `tests/j28-gateway-capture.mjs` for this ordering.

`tests/j28-hosted-capture.mjs --verify-part` requires `--pin` with the
independently verified review digest. It prefers `receipt.json`
(raw canonical receipt bytes written by `exportInstallation`) and falls
back to `installation.json`. Verified on `505676f6` via
`tests/j28-gateway-capture.mjs` (derives `disposable/disposable`,
writes mode `0600` files, passes `--verify-part` with
`PRISM_PACKAGE_DIR`/`PRISM_PACKAGE_PIN`/`PRISM_SLOT_PIN`, `observed: []`,
`37` incomplete, `releaseReady: false`, zero leakage), on `ffe562d1`
(still fails closed on empty `#ksel`), in `tests/browser-step-capture.mjs`
(positive + 6 negative `deriveJ28Facts` controls), and in
`.github/acceptance.test.mjs` (`13/13`). No live Google or ChatGPT
credentials ran; isolated runs still leave `J-28` incomplete.

`decodeUor1Token` in `verifier/browser-capture.mjs` now accepts both
3-segment direct bearers (`uor1.<claims>.<sig>`) and the actual
5-segment PKCE access tokens issued by `finishGrant`
(`uor1.<claims>.<sig>.<payload>.<43-char-binding>`), matching
`edge-translator-shim.js`'s `openGrant` check. `hasPkce` requires all
five segments plus a 43-character base64url `parts[4]` binding and
43-character `pkce_s256`, so a 3-segment direct bearer spoofing
`pkce_s256` or a 5-segment token with a malformed binding stays
`hasPkce: false` (`tests/browser-step-capture.mjs` now refuses 8
`deriveJ28Facts` negative controls). `tests/j28-gateway-capture.mjs`
also exchanges real `uor_code1.` PKCE authorization codes (including
clicking `#ok` in Chromium for the first grant) via `POST /oauth/token`
over `testnet.sock` on `505676f6`, asserts 5-segment tokens with
replay refusal (`400`), confirms all five fields (`hasPkce`, `clientId`,
`redirectUri`, `aud`, `subjectMatchesClaim`) survive across both action
and clean readback pairs, confirms `interceptedRedirect: true` and the
local package client both stay `client: 'disposable'`, and verifies
mode `0600` output with zero leakage.
