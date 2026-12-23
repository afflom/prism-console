# Publisher bootstrap and recovery

## Live parent observed on 22 December 2026

The authenticated Prism Console connection reported maintainer access. Both the public and authenticated MCP interfaces identified the same stable workspace. The [parent record](../../build/dispatch-model/models/publisher-parent.json) pins the workspace revision, serving executable, release, promotion, candidate, kernel manifest and MCP revision separately. The workspace revision and MCP revision have different meanings.

A second public read through the test client confirmed the promoted candidate, release digest, channel head and serving executable. The active catalog listed only `stable`. Live artifact digests and byte counts matched the archived copies of `/mcp-manifest.json`, `/artifacts/edge-kernel-manifest.json` and `/artifacts/edge-translator-shim.js`. The workspace pin still matched after the reads.

The published GraphQL schema exposes artifact staging, countersigning, approval and `deployApprovedRelease`. The installed edge adapter resolves its serving kernel before dispatching candidate preview requests. The candidate URL does not establish a separate running installation. The Testnet operator resolves to `uor://prism/prisms/testnet/operator`. Its live MCP verification tool accepts graph operations. The [SCM handoff](../../work/live_manager-app.js#L1342-L1453) and [edge resolver](../../work/live_artifacts__edge-translator-shim.js#L760-L854) define the release path. The resolver uses the authority’s DNS and IPNS identity, verifies signed ledger entries, reassembles UORC chunks and checks the Wasm digest before dispatch.

The 1.52.0 contributor manifest adds `rebuild_workspace`, `save_revision`, `open_revision`, `build_revision`, `preview_revision` and `run_testnet` relative to the pinned installation. Tool discovery alone cannot establish that the new runtime is installed.

## Recovery rehearsal

After the [contributor build and dependency installation](../../README.md#reproduce-the-contributor-build), run these commands in `build/dispatch-model`.

```sh
node tests/publisher-bridge.mjs
node tests/publisher-bridge.mjs --live
node --max-old-space-size=1900 tests/rollout.mjs --publisher-bridge
```

Only the second command reads the live publisher. It makes public, read-only MCP calls. It checks the release chain and archive and exercises rejection of a stale workspace, a missing artifact and a missing channel.

The first command reconstructs the complete rollback image from the pinned archive, checking all 37 chunked assets against their BLAKE3 commitments and the assembled image against SHA-256. The third uses fresh, filesystem-restricted processes and an isolated slot. A partial staging file left the original version active. Stale parent and corrupted image checks failed in both directions. After activation, native and portable workers reproduced the complete candidate from its own compiler inputs and passed 81 transitions apiece. A partial rollback file left the active candidate unchanged. Reopening the restored parent reproduced the original inventory.

| Isolated slot | Version | Assets | Image SHA-256 |
| --- | --- | ---: | --- |
| Before and after rollback | 1.51.0 | 41 | `4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01` |
| During rehearsal | 1.52.0 | 42 | `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd` |

## Preparing the 1.52.0 head on the installed publisher

Prism ADR 0062 places the multi-file transfer in MCP and bundle assembly in SCM. The connected publisher returned two different unsigned results for the same development image on 22 December 2026. The requests contained public digests, metadata and ordered chunk references. Neither request uploaded the distribution.

| Preparation path | Requested version | Returned version | Observed result |
| --- | --- | --- | --- |
| [SCM GraphQL request](publisher-head-report.json) | 1.52.0 | 1.51.0 | Reject before signing. The installed [argument mapping](../../work/uor_admission_v2.v1510.rs#L11819-L11831) drops the version. The browser also looks for `paeBase64` where the response provides `dssePaeBase64`. |
| [MCP assembly](publisher-assembly-report.json) | 1.52.0 | 1.52.0 | The installed [assembler](../../work/uor_admission_v2.v1510.rs#L10803-L10823) passes the arguments directly to the [head builder](../../work/uor_admission_v2.v1510.rs#L3461-L3532). Supply `version` and `bytes` alongside `targetVersion` and `kernelBytes`. |

The [independent check](../../build/dispatch-model/tests/publisher-head.mjs) pinned the workspace before and after MCP assembly. It checked the 1,661,605-byte kernel, all 218 bundle chunk references, descriptor digest, staged head predicate, emission tag, admission seal and exact DSSE pre-authentication bytes. The 1.51.0 receipt identifies the emitting installation. The head predicate must separately identify the proposed version. A new build requires fresh preparation, admission, asset receipts and review. Neither unsigned result constitutes a staging or deployment receipt.

## Cold resolver and workspace rehearsal

The [resolver test](../../build/dispatch-model/tests/publisher-resolver.mjs) loads the archived and generated JavaScript entry points byte for byte. The test replaces network I/O with isolated DNS, directory and ledger responses. It creates disposable Ed25519 signatures for resolver inputs. Active ledger records represent the state after approval in this fixture. They cannot establish publisher approval or demonstrate the transition from staging to activation.

The [archived 1.51 translator](publisher-recovery-report.json) served the parent when it saw a staged head with every chunk present. It also served the parent when an active head lacked one chunk. Once the missing chunk became available, discovery returned 29 anonymous tools, including the updated compiler interface. A later recovery record restored the archived manifest. In a separate [compiler run](publisher-parent-compile-report.json), the same archived translator loaded the candidate Wasm and reproduced the whole image over MCP. The kernel reported `releaseReady: false`.

Serving the new translator as a bundle asset does not switch the executing translator. With the same disposable account and private directory supplied, the archived entry point still fetched its original IPNS certificate directory and did not recognize the new account. The candidate entry point used the private binding successfully. Hosted verification needs this identity check alongside the kernel digest.

The generated translator runs on fresh native and portable instances. The [worker test](../../build/dispatch-model/tests/publisher-worker.mjs) supplies the existing private directory and SQLite grant storage bindings. Each instance discovered 33 authenticated tools and [reproduced all 8,358,284 bytes](publisher-worker-report.json). The portable instance reopened the revision sealed on the native instance. The private save was the only ledger write in this run. [Chromium](publisher-editor-report.json) opened the compiler and previewed a change to initial credits from four to two without saving.

The [selection run](publisher-selection-report.json) created two private edits and started two named Testnets. A cold instance reopened both heads and executed each selected revision through MCP. The two bundle digests differed and their kernel digest matched the original. There were six writes for setup and none during selection or execution.

## Reproduction

From the #8 integration commit `54e13eed046277ec80f4a2d973f38618abc00c0c`, run `node --expose-gc --max-old-space-size=1900 bootstrap/release-models.mjs --runtime-integration` after the contributor build. Use its `build/runtime-integration.json` here as `build/publisher-bridge-image.json`. The verifier requires SHA-256 `5d28454653f4c8d950093bcdeac62025e92fd8a9070776baa4c0440309dcef4b`. Run sequentially in `build/dispatch-model`.

```sh
node tests/publisher-head.mjs --live
node --expose-gc --max-old-space-size=1900 tests/publisher-worker.mjs --publisher-recovery
node --expose-gc --max-old-space-size=1900 tests/publisher-parent-compile.mjs
node --expose-gc --max-old-space-size=1900 tests/publisher-worker.mjs
node --expose-gc --max-old-space-size=1900 tests/publisher-worker.mjs --publisher-editor
node --expose-gc --max-old-space-size=1900 tests/publisher-worker.mjs --publisher-selection
```

Only the first command reads Prism. Recheck the stored response with `node tests/publisher-head.mjs --assembly`. For the GraphQL comparison, `node tests/publisher-head.mjs --request` prints the browser preparation request for the connected Prism Console’s `execute_graphql`. Save only `data.prepareKernelHead` as `build/publisher-head-input.json` and run `node tests/publisher-head.mjs`.

## SCM correction on the expanded runtime

The #8 input from `a33a3b51` includes the typed Studio fields, cross-OS identity updates and intent contracts. The same pre-signing failure was present in its generated manager. The kernel returned a verified `dssePaeBase64` with no separate payload type. The manager required `paeBase64` before it could reach its existing statement checks.

The [bootstrap change](../../build/dispatch-model/bootstrap/publisher-head.mjs) updates the compiler's SCM input. It uses the generated release policy for the media type when absent, preserves the exact DSSE bytes and rejects conflicting fields. The existing version, kernel, bundle, ordered chunk, signer and draft checks remain in place. The [rebuild](../../build/dispatch-model/bootstrap/publisher-rebuild.mjs) produced a child, reloaded its resident compiler inputs and reproduced every byte without applying the change twice.

| Image | Live unsigned head | Archived translator rebuild | Isolated recovery |
| --- | --- | --- | --- |
| #8 expanded, 8,342,705 bytes | [217 references](publisher-expanded-assembly-report.json) | [Exact](publisher-expanded-parent-compile-report.json) | [Restored](publisher-expanded-recovery-report.json) |
| SCM correction, 8,344,227 bytes | [217 references](publisher-scm-assembly-report.json) | [Exact](publisher-scm-parent-compile-report.json) | [Restored](publisher-scm-recovery-report.json) |

In those reports the browser field describes the installed 1.51 manager. The [corrected manager test](../../build/dispatch-model/tests/publisher-scm.mjs) ran the generated block up to the custody check against its own kernel's GraphQL response. It [accepted the exact signing bytes and refused 11 changes](publisher-scm-report.json), including wrong versions, divergent signing fields, changed statements and reordered chunks. No signature, artifact write or release followed. The editor and two-Testnet observations above belong only to the earlier integrated image.

For this run use the #8 `--extended-integration` output `build/runtime-expanded.json` as `build/publisher-bridge-expanded.json`. The [image pins](../../build/dispatch-model/verifier/publisher-images.mjs) separate results for each distribution.

```sh
node --expose-gc --max-old-space-size=1900 bootstrap/publisher-rebuild.mjs --expanded
node tests/publisher-scm.mjs
for image in --expanded --scm
do
  node tests/publisher-head.mjs --live "$image"
  node --expose-gc --max-old-space-size=1900 tests/publisher-parent-compile.mjs "$image"
  node --expose-gc --max-old-space-size=1900 tests/publisher-worker.mjs "$image" --publisher-recovery
  node --expose-gc --max-old-space-size=1900 tests/publisher-worker.mjs "$image" --smoke
done
```

## Remaining publisher checks

Keep #35 open for the admitted distribution, a publisher-recognized isolated Testnet identity and installation receipts. Verify the actual translator in use, authenticated directory and durable storage there. Repeat the editor, compiler, revision, named Testnet, interrupted activation and recovery checks against that installation. The local replay does not demonstrate a hosted change. Stable was unchanged.

## Confirming the running translator

A working compiler and a matching tool list alone cannot confirm that the workspace dispatcher runs. The [session check](../../build/dispatch-model/verifier/publisher-session.mjs) compares a compiler edit with a revision preview of the same operations. It requires the expected account and Testnet owner in both cases.

The [paired observation](publisher-scm-compatibility-report.json) used the same SCM-corrected Wasm, public certificate and disposable maintainer in two fresh resolvers. The archived translator read the certificate from the IPNS fixture. The generated translator used the private directory binding. Both recognized the maintainer, listed 33 tools and computed the same checkpoint through `rebuild_workspace`. Only the generated translator reproduced that checkpoint through `preview_revision`. The archived translator returned `draftId required`. The test made no ledger writes. Run it with `node --expose-gc --max-old-space-size=1900 tests/publisher-worker.mjs --scm --publisher-compatibility`.

## Running publisher and cold recovery

With a resolved kernel, `/?bootstrap=1` now reports the kernel digest, admission version, workspace source and IPNS name. The page links to the installed SCM and Testnet controls. It contains no signing script. Without a resolved kernel, the original recovery form still returns HTTP 503. The [browser and compiler test](../../build/dispatch-model/tests/publisher-view.mjs) compared the recovery HTML byte for byte with the preceding build and checked the active page at 390 by 844 pixels.

| Input or result | Reproduction |
| --- | --- |
| Expanded runtime `89efdfd3` | #8 at `a33a3b51`, run `bootstrap/release-models.mjs --extended-integration` with the handoff seed. |
| Studio and SCM `1497af91` | #27 at `31e1afa4`, use the preceding output as `build/runtime-expanded.json` and run `bootstrap/studio-handoff.mjs --publisher-head`. The [SCM check](publisher-combined-scm-report.json) refused 11 changes. |
| Running publisher `dc37ea01` | Use the preceding output as `build/combined-handoff.json` on #35. The [installer](../../build/dispatch-model/bootstrap/publisher-view.mjs) includes the recovery labels and preview heading change from #8 at `8cc2816c`. Apply it once. The Studio input already includes the SCM change. |

Run from `build/dispatch-model` on #35. Only the final command contacts the live publisher. It requests an unsigned head and checks the parent again.

```sh
node --expose-gc --max-old-space-size=1900 bootstrap/publisher-rebuild.mjs --combined --publisher-view
node tests/publisher-scm.mjs --combined
node tests/publisher-scm.mjs --view
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/publisher-combined-view.json
node --expose-gc --max-old-space-size=1900 tests/publisher-view.mjs --view
node --expose-gc --max-old-space-size=1900 tests/publisher-view.mjs --view --portable
node --expose-gc --max-old-space-size=1900 tests/publisher-worker.mjs --view --publisher-editor
node --expose-gc --max-old-space-size=1900 tests/publisher-parent-compile.mjs --view
node --expose-gc --max-old-space-size=1900 tests/publisher-worker.mjs --view --publisher-recovery
node tests/publisher-head.mjs --live --view
```

The [graphical editor](publisher-view-editor-report.json) previewed `setPublisherTitle` through MCP. Native and portable compilers agreed on the [edited distribution](publisher-view-report.json), including the unchanged Wasm and runtime library. Each refused four invalid titles. Both engines passed 86 independent stage checks each. The [archived translator](publisher-view-parent-compile-report.json) rebuilt all 8,350,588 bytes. The [recovery replay](publisher-view-recovery-report.json) kept the parent active with an incomplete distribution and restored it after switching. It also confirmed that the legacy translator did not recognize the new directory binding.

The [live unsigned assembly](publisher-view-assembly-report.json) bound 220 ordered references to version 1.52.0. The [generated SCM](publisher-view-scm-report.json) verified signing bytes and refused 11 mutations. No signature, staging or installation occurred. The runtime interface digest stayed constant. The inventory now counts 685 callbacks in 24 groups requiring model review and 147 generic callbacks. The capabilities file remains unchanged at SHA-256 `a6ba195aa2850eeb71aefb48fb12582520097d7dba3aad0e6f6843ca5a781672`. Runtime completeness and hosted installation remain open.

The [preview replay](publisher-view-preview-report.json) ran #8's `tests/edge-display.mjs` at `8cc2816c` on the combined build. To reproduce, substitute `publisher-combined-view.json` for `edge-display.json` in the build input path, `combined-handoff.json` for `runtime-expanded.json` and `publisher-view-preview-report.json` for the output name. Both engines produced the same edited preview, preserved the quoted accessible heading and returned 404 for missing, duplicate and dismissed proposals.

## Verifying a session across restarts

The translator check now compares the compiler's base source with the pinned workspace, independently computes the BLAKE3 digest of the canonical checkpoint and compares the entire preview body. This prevents two responses from passing on a shared incorrect digest. In the [paired replay](publisher-view-compatibility-report.json), both translators exposed the 33 tools. Only the generated translator handled the preview. It passed the independent check. The verifier then refused a stale base with a recomputed digest, a matching pair of incorrect digests and a changed preview result with an unchanged ID. Run `node --expose-gc --max-old-space-size=1900 tests/publisher-worker.mjs --view --publisher-compatibility`.

Two [fresh processes](publisher-view-sessions-report.json) reproduced the same authenticated preview of `setPublisherTitle`. Both refused all six faults in the #17 driver. To reproduce on #17 at `c5facef8`, use this branch's `verifier/publisher-session.mjs`, supply the running publisher image as `build/combined-handoff.json`, set the corresponding SHA-256 in `tests/named-rehearsal.mjs` and change the test operation in `tests/named-session.mjs` from `setTitle` to `setPublisherTitle`. Run `node --max-old-space-size=1900 tests/named-rehearsal.mjs --combined --sessions-only`. This uses local SQLite and stops before saving a revision.

Both engines returned the [same standards findings](publisher-view-standards-report.json). The witness has the wrong or missing type and does not match the catalog commitment. Admission also refuses the host toolchain and graphical authoring declarations. The earlier manager script audit failure is absent. This check ran #27's `tests/handoff-standards.mjs` at `205bee0` with just the `publisher-combined-view` image and its SHA-256, using the corrected Studio expectations and retaining the returned contradictions. The stage checks above establish internal consistency. These outstanding findings still prevent release.

## SCM partition correction

The 217-reference measurements above used the 38,500-byte transport ceiling. They demonstrated unsigned preparation only and must not be used as staging inventories. SCM uses a 38,000-byte plan and preserves UTF-8 boundaries. The [combined image](publisher-combined-assembly-report.json) and [running publisher image](publisher-view-assembly-report.json) each produced 220 references. The live 1.51.0 publisher returned the same ordered references and tags for each unsigned 1.52.0 descriptor. The first tag begins with 27f991a9 and c4bb5f2c respectively. Each descriptor matched the distribution entries from #38's stageInputs at c384ff5. No uploads, signatures, proposals or activation occurred.

The partition test runs the generated manager's stageParts and independently computes each tag. It also exercises split two-, three- and four-byte characters and rejects missing, reversed or substituted references. Supply observed references as the third argument to headRequests when checking a staging run. The signed resolver rehearsal now uses the corrected partitioning for the development distribution. The [recovery run](publisher-view-recovery-report.json) retained the parent with a missing final part and restored it after switching.

```sh
for image in combined view
do
  node tests/publisher-partitions.mjs --"$image"
  node tests/publisher-scm.mjs --"$image"
  node --use-env-proxy tests/publisher-head.mjs --"$image" --live
done
node --expose-gc --max-old-space-size=1900 tests/publisher-worker.mjs --view --publisher-recovery
```

## Isolated workspace transport

The historical 0bbdb0e checkout produced a separate **local Testnet image** built from dc37ea01. Its SHA-256 is `5195b768d1210087aaacdbec62b2df4c1b24043fdfc8c5e440ee1c0144d52d3b`. It is not the candidate for stable. The installed translator must be the generated entry point. Serving it only as an asset leaves the previous public transport active.

The running publisher build used fetchWithTimeout on a kernel fetch effect. Draft signing produced a public Rekor URL. A second read path in compareIsolated called execEffect without a kernel. Changing hostnames or installing a directory would leave these paths unchanged. The [installer](../../build/dispatch-model/bootstrap/testnet-ledger.mjs) now carries the binding into both paths and routes workspace Rekor operations through a [private service](../../build/dispatch-model/src/testnet-ledger.js). Without a kernel the isolated entry point refuses service instead of presenting the public anchor form. DNS, IPNS, delegation and signed kernel resolution retain their separate resolver reads.

### Publisher bindings

Configure PRISM_DIRECTORY and durable PRISM_OPENID storage on the dedicated slot. PRISM_WORKSPACE_LEDGER is a private service binding with fetch(Request). PRISM_LEDGER_ID is the lowercase 64-character SHA-256 identifier from the authenticated installation. Never derive it from request headers. The service must check the x-prism-ledger pin before any write, persist only in its assigned namespace and echo the pin on responses. GET /identity returns a JSON object with ledgerSha256. The supported POST paths are /api/v1/index/retrieve, /api/v1/log/entries/retrieve and /api/v1/log/entries. The worker constructs binding requests with a non-routable origin and forwards no caller credentials. It rejects redirects and mismatches. A failed write does not retry on the public ledger.

For #27 and #34 use [the shared comparison](../../build/dispatch-model/verifier/publisher-ledger.mjs) with the publisher-authenticated installation receipt digest, ledger digest and each session's observed x-prism-ledger header. A successful local probe cannot establish publisher authority. No authenticated installation receipt, hosted ledger or live recovery reference has been supplied.

### Reproduction

With build/publisher-combined-view.json from the running publisher recipe, run

```sh
export CHROMIUM=/usr/bin/chromium
node --max-old-space-size=2100 bootstrap/testnet-ledger.mjs
node --expose-gc tests/stage.mjs --bundle build/publisher-testnet.json
node tests/testnet-cache.mjs
node tests/testnet-ledger.mjs --testnet
node --expose-gc --max-old-space-size=2100 tests/publisher-worker.mjs --testnet
for check in publisher-editor publisher-selection publisher-recovery
do
  node --expose-gc --max-old-space-size=2100 tests/publisher-worker.mjs --testnet --"$check"
done
```

The [two-ledger run](publisher-testnet-ledger.json) used one disposable account and draft identifier with different values. Two fresh translator instances reopened the two SQLite stores independently. The test refused a missing service, another ledger, an offline service, a mismatched identity body, a redirect and a disconnect at write time. The last case attempted the write once. No workspace calls reached the public transport. The resolver fixture handled the delegation index separately. Both engines passed 86 stage checks.

The [worker run](publisher-testnet-worker-report.json) discovered 33 tools, reopened the same sealed revision and reproduced 8,355,062 bytes on each engine. [Chromium](publisher-testnet-editor-report.json) previewed the publisher title. The [selection test](publisher-testnet-selection-report.json) provisioned and started two distinct instances and executed each from a fresh worker. The [recovery exercise](publisher-testnet-recovery-report.json) retained the parent for an incomplete distribution and restored it after switching. All records are local observations with disposable credentials. The SQLite adapter implements the test transport only.

### Cache isolation

The original 1234b0d8 transport separated the SQLite ledgers but retained a module-wide data cache. Draft, flow and namespace effects can use identical keys on different ledgers. The [cache regression](../../build/dispatch-model/tests/testnet-cache.mjs) reproduces that overlap using the parent translator's actual effects. On 5195b768, the data cache is partitioned by the configured ledger digest. Reading, overwriting, deleting or clearing entries in one partition leaves the other intact. Eight attempts with absent or malformed ledger IDs failed. Signed kernel resolution and immutable asset caching remain independent.

The recovery test starts the archived 1.51.0 entry point. Its three unmatched public index lookups receive empty lists locally, with no forwarding. The generated Testnet worker continues to reject any unmatched public workspace traffic. This distinction keeps the archived translator's behavior visible during rollback.

## Named lifecycle through the generated Testnet translator

The [local run](publisher-testnet-lifecycle.json) sends the page, editor and MCP requests through the generated resolver entry point for `5195b768`. The resolver serves the candidate manifest on each load. Each MCP response must carry the SQLite fixture's ledger digest. Reconnect clears session storage, opens the same database again and imports a fresh translator module within the same process. Both sessions agreed on the checkpoint and rejected nine altered observations each.

Across ten transitions, Chromium and a separate MCP caller agreed on seven executions. Alpha started in Active, changed its title on upgrade and restored its original bundle on rollback. Beta kept the same head and ran OfflineReady throughout. Retirement blocked execution and a later start event remained rejected. The replacement ran the upgraded revision. The fixture recorded 202 identity probes, 841 reads and 14 writes. No workspace requests escaped to the public ledger. These results cover local integration only. The ledger identity is synthetic and cannot serve as a publisher installation receipt.

Use the generated Testnet image above. Set LIFECYCLE_MODEL to the absolute build/dispatch-model directory in a separate [#17 checkout at 3806df1](https://github.com/afflom/prism-console/tree/3806df10d47648b502ed9de2e49187685515a8a1/build/dispatch-model) with its dependencies installed. From this branch's build/dispatch-model run

```sh
CHROMIUM=/usr/bin/chromium node --expose-gc --max-old-space-size=2100 tests/publisher-lifecycle.mjs --testnet "$LIFECYCLE_MODEL"
```

## Private staged receipt reads

The current offline image is `f200541f6506ee6ee498f0af9d3e78f1ddbe520646674adc326b71ac68a1a63e`.
Use the Testnet build commands above at this revision. Keep the prior
5195b768 package and reports for comparison only. That translator blocked
single receipt reads during countersign preparation. The new translator
`2f5f35a132d5deceea694e2474ed9d9c47a2478442f851c49931ef132c5e4611`
maps only exact single-entry reads to a private batch of one. It returns
404 on an empty batch and refuses malformed or mismatched results.
The kernel, storage interface and stable service are unchanged.

See [fresh evidence](f200541f/) for the SQLite isolation, parent staging,
editor, rebuild, selection, recovery and countersign checks. Both native
slot workers rebuilt 8,356,968 bytes. The archived controller still refuses
three evidence assets. No operator installation is verified.

## Unsigned installation request for the Foundation operator

[Review the request](publisher-installation-request.json) with SHA-256 `5ef3fdc3482310ce72baffc33553a024fbc500eaee122d45a3c46eea77116594`. It is a proposed offline handoff. No provisioning API or hosted installation is asserted. From build/dispatch-model run `node tests/publisher-installation.mjs` to reconstruct it from the pinned Testnet bytes and recovered 1.51.0 archive. Compare the generated build/publisher-installation-request.json byte for byte with this file. It binds the ordered SCM reference list, kernel, workspace source, inventory and generated translator.

The Foundation operator should review the dedicated slot and [binding requirements](#publisher-bindings) privately. Install the generated entry point as the worker with the requested bindings only in that isolated slot. Leave stable unchanged. Confirm the installed image and entry point independently through publisher configuration. Test interruption and restoration against the recovery pins on the isolated slot with public writes disabled. Retain the recovery report privately. Restore and recheck the requested Testnet before reporting it installed.

### Checking a returned receipt

The proposed receipt is [canonical JSON](../../build/dispatch-model/verifier/canonical.mjs) in UTF-8 with no trailing newline. The operator confirms that all requested bindings are installed by attesting to the exact request digest. Use these fields only.

| Field | Required value |
| --- | --- |
| type | prism.publisher.installation.v1 |
| publisher | uor://uor.foundation |
| scope | isolated-testnet |
| status | installed |
| requestSha256 | SHA-256 of the exact request file |
| bundleSha256, entryPointSha256 | Installed image (request imageSha256) and active worker entry point digests from the request |
| ledgerSha256 | Publisher-pinned private ledger identity |
| slotSha256 | Digest of the publisher's unique isolated slot identifier |
| recoveryReportSha256 | Digest of the operator's recovery report |

Obtain the **current receipt digest** from an authenticated Foundation operator channel independent of the worker. Check the intended slot, current installation and recovery report with that operator. Never use a digest computed solely from a downloaded receipt or supplied by the worker as the trust source. Keep the receipt and private values outside the checkout. Run locally

```sh
node tests/publisher-installation.mjs "$RECEIPT_PATH" "$AUTHENTICATED_RECEIPT_SHA256"
```

The [verifier](../../build/dispatch-model/verifier/publisher-installation.mjs) checks the authenticated bytes and compares the receipt to the independently reconstructed request. It cannot authenticate the operator, establish freshness or inspect the recovery exercise by itself. A local test with a simulated receipt rejected 16 changes. No simulated receipt was saved.

| Consumer | Compare with verifier output |
| --- | --- |
| #15 private revision report installationSha256 and #17 manager bundle | imageSha256, beginning f200541f |
| #27 browser and machine environment.ledger.installationSha256, #31 and #34 independent review | receiptSha256, supplied in the returned ledger object |
| #17 and #46 before and after reconnect, #27 both interfaces | Same authenticated receipt and slot, plus x-prism-ledger matching ledger.ledgerSha256 on each session |

Use observePublisherLedger with the verified ledger and response headers. Stop if the slot or authenticated receipt changes between sessions. Keep the account and privilege checks separate from installation verification. The receipt does not grant maintainer rights.

The receipt uses [#31 at ac8b3c24](https://github.com/afflom/prism-console/blob/ac8b3c24/build/dispatch-model/verifier/publisher-review.mjs)'s type and bundleSha256 field. The request and the local summary use imageSha256 for those same bundle bytes. With PRISM_REVIEW_VERIFIER set to the absolute path of that checkout's verifier/publisher-review.mjs, running the offline test accepted identical simulated receipt bytes through both verifiers. Independent review refused a swapped bundle and #35 refused all 16 altered cases. The unsigned request remained byte-identical.

## First submission through the archived receiver

[Parent intake](../../build/dispatch-model/tests/parent-intake.mjs) exercises the full-size compact #38 fixture using the archived translator and kernel together. The first pass uses the exact restored archive. The second pass changes only the bundled proposals directory to include disposable maintainer certificates. The archive reads that asset before the external directory. Only the second pass can read the queue. It starts and ends empty on the isolated ledger. Both submissions fail the Rank 36 seal check before staged receipt lookup. The archive expects 7.8.0 and the dc37ea01 fixture emits 7.9.0. No hosted receipt, permission or approval follows from either pass.

From the #38 build/dispatch-model directory with BRIDGE set to the absolute path to this branch's build/dispatch-model, run

```sh
node --max-old-space-size=2300 tests/stable-release.mjs "$BRIDGE/build/publisher-combined-view.json" build/handoff-files-child.json --view --parent-intake "$BRIDGE/tests/parent-intake.mjs"
```

## First-upgrade staging with the installed controller

The [parent staging test](../../build/dispatch-model/tests/parent-staging.mjs) uses the archived kernel and translator with a disposable certificate directory. The archived GraphQL prepareKernelHead operation selects 1.51.0 even when passed 1.52.0. The archived MCP assemble_kernel_bundle operation preserves 1.52.0 and the exact ordered references. The test uses that head and calls the archived prism_encode_uorc_stage for each part from #38. It compares the bytes, tag, part position and count, verifies each 7.8.0 seal and checks the posted DSSE signatures against the disposable key.

| Development image | Ordered bundle parts | Verified fixture writes | Refused |
| --- | ---: | ---: | ---: |
| [dc37ea01](parent-staging-dc37ea01.json) | 220 | 393 | 3 |
| [5195b768](parent-staging-5195b768.json) | 220 | 393 | 3 |

Both refused runtime-capabilities.json, standards-conformance-witness.json and capability-conformance-transcript.json. Each refusal produced zero writes. The 393 verified entries include the kernel head. The synthetic ledger is discarded. The proposal queue remained empty. No partial inventory was submitted for approval.

Set RELEASE to the absolute build/dispatch-model directory of #38 at c63aaef. After generating both development bundles, run

```sh
node --max-old-space-size=2900 tests/parent-staging.mjs "$RELEASE/verifier/stable-release.mjs" --view
node --max-old-space-size=2900 tests/parent-staging.mjs "$RELEASE/verifier/stable-release.mjs" --testnet
```

The separate #34 test passes its two-document distribution in memory. No installation request or release policy changed. The 7.9.0 verifier still requires 7.9.0 receipts. Accepting the parent's receipts for an actual upgrade would require a reviewed version-specific verification path and complete release evidence.

## Single-slot installation and recovery

[The slot entry](../../build/dispatch-model/publisher/slot.mjs) supplies the four requested bindings to the exact translator in f200541f. [The storage adapter](../../build/dispatch-model/publisher/storage.mjs) implements the private ledger and grant transaction interface using a single local SQLite database per slot. It has no HTTP listener. Only the generated worker receives the private service object. This deployment option assumes a Foundation-managed Node 24 host with persistent local storage, one active worker process per database and a trusted HTTPS gateway supporting Web Request and Response objects. The operator still needs to confirm the hosting environment. An ephemeral filesystem or multiple replicas with independent copies would lose the shared ledger and spent-code guarantees.

### Build and test without credentials

From build/dispatch-model after the Testnet image build above, use a fresh package directory. The [packager](../../build/dispatch-model/bootstrap/package-slot.mjs) checks the request digest and includes the unmodified image, canonical installation request, two adapter modules and the restored parent archive.

```sh
node bootstrap/package-slot.mjs build/slot
(cd build/slot && sha256sum SHA256SUMS && sha256sum -c SHA256SUMS)
node tests/slot.mjs build/slot --testnet
node tests/slot-countersign.mjs build/slot --testnet
tar --sort=name --mtime='UTC 2020-01-01' --owner=0 --group=0 --numeric-owner -czf prism-testnet-f200541f.tar.gz -C build/slot .
```

Compare the SHA-256 of SHA256SUMS to the independently reviewed value `6d4f63efd243b6b1d592ae5d4107a4a3c0d1c74b9b9a5ee155d02e8ba35bfd99` before executing the package. Two builds matched. The current installation request is `5ef3fdc3482310ce72baffc33553a024fbc500eaee122d45a3c46eea77116594`.

The archive digest is `cda15ab163f8ced6dfa0e2380383228a439530635ed07a1f558abdedd0390a30`.
The [countersign test](f200541f/slot-countersign.json) stages a genesis header,
reopens SQLite in another worker, submits a disposable proposal referencing
that part and checks the returned statement and signing bytes. A separate
single-tag synthetic head exercises the kernel's readHead checkpoint through
signature coverage on both engines. Missing heads and unpinned parts fail.
This checkpoint exercise stops before writing any approval. The full 220-tag
case exceeds the 64-tag service limit and is tracked on #48.

[Cold observations](f200541f/slot-review-report.json) used Node 24.22.3, temporary credentials and a signed resolver fixture. Each new isolate imported only the packaged modules and Node built-ins. The external harness supplied DNS and signed resolver reads and disposable account requests. The test stored a sealed draft, found its exact receipt after a cold start, rejected a damaged database and recovered that draft and a spent record after restoration. The ledger refused an incorrect pin, invalid signature and conflicting key ID. An identical concurrent append returned one record. Grant tests covered rollback, bounded expiry scans and concurrent redemption. These checks never contacted a publisher deployment.

### Foundation operator procedure

1. Verify the package as above. Place it read-only on the private host. Reserve a dedicated HTTPS origin and configure the isolated, signed DNS and kernel resolver to serve f200541f and its ordered parts. Retain the prior signed resolver configuration and recovery archive. Keep stable unchanged. The adapter verifies the resolved manifest and translator before serving requests. The operator must independently verify the active image and resolver records. Do not trust the first responding host.
2. Use a private persistent directory owned by the service account with mode 0700. Supply the authenticated ledger identifier as a nonzero lowercase SHA-256 hex string. On first provisioning only, run the following from the package directory with the database path and ledger identifier supplied privately. Initialization is exclusive. Startup never creates a missing database.

```sh
node --input-type=module -e 'import {initialize} from "./storage.mjs"; initialize(process.env.PRISM_DATABASE,process.env.PRISM_LEDGER_ID)'
```

3. In the trusted gateway, pass a fixed origin, the database path, the same ledger identifier and the operator-issued private directory object. None may come from client headers. The entry checks the pinned bytes, database identity, resolver responses, discovery and ledger header before returning. Mount only the returned fetch function. There is no dependency on the build checkout, npm packages or a local installer after provisioning.

```js
import {openSlot} from './slot.mjs';
const slot = await openSlot({
  origin: configuredOrigin,
  database: process.env.PRISM_DATABASE,
  ledgerSha256: process.env.PRISM_LEDGER_ID,
  directory: privatePublisherDirectory
});
export default {fetch: request => slot.fetch(request)};
```

4. Verify a fresh browser and MCP session on that origin, the authenticated directory, observed ledger header and private revision readback. Keep raw identifiers, directory data, private keys and database files off GitHub. The supplied grant store implements the issuer transaction interface. The reviewed issuer discovery points at stable. The adapter refuses isolated issuer discovery, JWKS and OAuth identity routes with HTTP 503. Do not redirect those requests to stable. A separately reviewed issuer origin, clients and keys are required for hosted issuer flows.
5. For recovery, drain requests, call `await slot.close()` and stop the process. Preserve a verified offline snapshot of the closed SQLite database on protected storage. Keep grants and ledger together. Never restore stale spent-code state into service. Reconcile changes since backup and invalidate outstanding grants before reopening after data loss. On storage damage, quarantine the damaged file, restore the verified snapshot to a private file with mode 0600, verify its independently recorded digest and ledger identity and repeat step 3. Check the last committed private receipt and spent records before re-enabling traffic. If checks fail, keep the slot offline.
6. For a failed image installation, withdraw the isolated route. Use the operator's governed signed resolver rollback to the saved predecessor and its matching original translator. Verify recovery-1.51.0.json against the recovery digest in the request and repeat the [archived recovery](#running-publisher-and-cold-recovery) checks. The Testnet adapter deliberately rejects a different image. Do not serve the archived public translator as a private ledger worker. Reopen the isolated slot only after independently verifying its bindings again.

Only the operator can authenticate the actual installation receipt and recovery observation. The local package never emits either.

### Replaying the packaged entry on fresh workers

Use the same package as above. Set CHROMIUM to the path of a local Chromium executable. Run these from build/dispatch-model.

```sh
for check in editor selection recovery
do
  node --expose-gc --max-old-space-size=2400 tests/publisher-worker.mjs --testnet --slot build/slot --publisher-$check || exit 1
done
node --expose-gc --max-old-space-size=2400 tests/publisher-worker.mjs --testnet --slot build/slot
```

[The harness](../../build/dispatch-model/tests/slot-probe.mjs) pins the manifest, checks each packaged file and compares the installed image with the requested input before importing code. Each [worker thread](../../build/dispatch-model/tests/slot-server.mjs) imports only the package and Node built-ins. An offline resolver supplies signed fixture records. The harness checks the ledger header on every external MCP response and counts durable entries directly in the local database. The package performs its own startup probe, excluded from the external header count.

Historical observations for 5195b768 follow. See [current reports](f200541f/) for f200541f.

- [Chromium](slot-editor-report.json) enrolled a disposable browser key. Reopening with the resulting directory allowed a publisher-title preview with zero ledger writes.
- [Revision and rebuild](slot-worker-report.json) discovered 33 tools. Two separate native workers opened the same sealed revision and regenerated all 8,355,062 bytes. Only the original save created an entry. The earlier translator comparison covers the portable engine.
- [Selection](slot-selection-report.json) saved two different revisions, provisioned alpha and beta and started both. A fresh worker checked both heads and selected bundles and executed both without adding to the six stored entries.
- [Recovery](slot-recovery-report.json) tried a fresh package worker at each of five resolver states. Only the complete, selected Testnet started. The parent, staged child, incomplete child and restored parent each produced the expected installation mismatch. The archived 1.51 translator served the original manifest before selection, during interruption and after rollback.

These observations use isolated local storage and disposable keys. The hosted environment, live directory, operator receipt and hosted recovery remain open.

### Named lifecycle through the package

Point LIFECYCLE at the absolute build/dispatch-model directory from #17 at 3806df1 and use the package above. The lifecycle-model flag selects the extended browser timeout. The initial 60-second wait expired during concurrent compiler tests.

```sh
CHROMIUM=/usr/bin/chromium node --expose-gc --max-old-space-size=2400 tests/publisher-lifecycle.mjs --testnet "$LIFECYCLE" --slot build/slot --lifecycle-model
```

[The packaged replay](slot-lifecycle.json) opened three fresh worker threads for the initial page, the disposable browser directory and the reconnect. All 202 observed MCP responses identified the same private ledger. The two authenticated sessions reproduced the same source and checkpoint and each refused nine altered observations. Fourteen entries persisted in SQLite. Ten accepted transitions covered provision, start, upgrade, rollback, stop, retirement and replacement. A rejected start left the retired head intact. Seven browser executions matched direct MCP readbacks across three distinct bundles, including the unchanged peer. The resolver, account and storage were local fixtures. This result supplies no publisher installation receipt.

### Cold lifecycle after the receipt fix

The [f200541f package run](f200541f/slot-lifecycle.json) repeated the #17
sequence above with the new manifest. It exercised ten transitions, seven
paired browser and MCP observations, three cold slot openings and 202
ledger response headers. The retired start was refused and the peer stayed
unchanged. This is a disposable resolver run. Hosted verification and a
Foundation receipt remain outstanding.

## Offline compact service with the private ledger

This separate experiment uses the Studio development image at
[#8 d3a8397](https://github.com/afflom/prism-console/blob/d3a8397/docs/evidence/runtime-admission.md#studio-numeric-checks-and-graphical-path-style).
Set ADMISSION to that checkout's build/dispatch-model directory. Run
from build/dispatch-model here with the contributor dependencies installed.

```sh
node --max-old-space-size=2350 bootstrap/testnet-ledger.mjs --studio "$ADMISSION/build/studio-paths.json"
node --max-old-space-size=2300 tests/testnet-ledger.mjs --studio
```

The installer reads the first parameter of runKernelRequest and
compareIsolated from their function declarations. This preserves the
ledger context after the build compacts local names. The f26824e3 input
produced 433e8309, 8,364,198 bytes, with unchanged Wasm.
The [private storage test](publisher-studio-ledger.json) used two SQLite
fixtures and cold reopen on both engines. Seven probes, 19 reads and two
writes completed with six refusals and no public workspace requests.

The original installer without --studio still produced f200541f byte
for byte. The existing package manifest 6d4f63ef and all five files
matched. The new experiment does not change the installation request or
authorize deployment. Only f200541f is in the reviewed operator package.

### Testing the merged provider ownership rules

The f200541f package remains limited to isolated tests. It predates the
#12 protection against a second account linking an existing provider
identity. The following local control uses #8's Studio build with the
ownership rules installed before the last name compaction pass.

```sh
(cd "$ADMISSION" && node --max-old-space-size=2350 bootstrap/studio-paths.mjs --ownership)
node --max-old-space-size=2350 bootstrap/testnet-ledger.mjs --studio-owned "$ADMISSION/build/studio-owned.json"
node --max-old-space-size=2400 tests/testnet-ledger.mjs --studio-owned
```

Input 784e60c9 yielded 6fc8df34, 8,373,641 bytes. This matches applying
the corrected ownership transform to the 433e8309 private image byte for
byte. [Two SQLite ledgers](publisher-studio-owned-ledger.json) passed cold
reopen, 19 reads, two writes and six refusals on the local resolver with
zero public workspace requests. This does not update operator pins or
demonstrate real provider enrollment.

### Queue recovery from private SQLite

Use the earlier 433e8309 control for an independent comparison to #48.
Build head-coverage.json as in [head coverage](head-coverage.md) and put
it in build/. Set STABLE to the build/dispatch-model directory of #38
at 5b14c33. Start from the Studio build without ownership in this test.

```sh
node --max-old-space-size=2900 tests/staging-inventory.mjs \
  --bundle build/publisher-studio.json --private-storage --queue-faults \
  --compact-review "$STABLE/verifier/stable-release.mjs" --evidence build/private-cold.json
```

[Native and portable](private-cold.json) each passed 19 cases and upload
resumption. Each valid full submission wrote one candidate. After closing
and reopening SQLite and loading a fresh translator module, the queue
reported ready_to_sign and closure covered all 398 records, digest
db090e47bd3af75ad13c666da0f3f6ffcdbc19aa7196b0998dac633066629e78.
There were 12 inline references, a 33,356-byte index, a 15,482-byte
payload and a 20,879-byte envelope. The active revision stayed unchanged.

All refused submissions wrote zero candidates. Three additional direct
fixture insertions of deliberately malformed full inventories exceeded
the storage adapter's 524,288-byte request limit. The test checks HTTP
400 and absence on readback, and records null for closure in those cases.
They are storage refusals. The original fixture suite still reports
the separate closure refusals. Its 13 cases and upload resumption matched
the #48 report with the six queue fault cases excluded.

The kernel used disposable identities and the private service binding.
Global fetch was disabled. This harness exercises the kernel entry point
and SQLite adapter in one process. Hosted restart, voting and installation
remain unverified.

### Handoff model integration

Use the [4931d293 editor](https://github.com/afflom/prism-console/blob/00b672d/docs/evidence/runtime-admission.md#handoff-review-with-the-compact-queue-ownership-and-studio)
as a separate local input. ADMISSION is the #8 build/dispatch-model directory.

```sh
node --max-old-space-size=2600 bootstrap/testnet-ledger.mjs --studio-review "$ADMISSION/build/lexical.json"
node --max-old-space-size=2600 tests/testnet-ledger.mjs --studio-review
```

The [8,360,295-byte result](publisher-studio-review-ledger.json) is
574b3a3e86670c20c8a132b7dc3a34cd826d56224df8d4ae915dddb9759d8660.
It preserves the editor's kernel. All three Studio variants passed
the two-engine private ledger test, including cold reopen, two writes,
19 reads and six refusals per run. No public workspace calls occurred.
The review build contains #12 and the modeled handoff controller.
It remains outside the operator package and is not a hosted receipt.

### Ordered reference rehearsal for the replacement

Keep the isolated DNS authority and signed head for the fixture. Use each
successor chunk's actual SCM tag and BLAKE3 digest in order. The test checks
the count and canonical hash of the list supplied by the resolver against
the unsigned request in the independently pinned package before cold start.

```sh
node bootstrap/package-slot.mjs build/controlf200
node bootstrap/package-slot.mjs build/rehearsal574 --studio-review
node bootstrap/package-slot.mjs build/rehearsal574check --studio-review
diff -rq build/rehearsal574 build/rehearsal574check
(cd build/rehearsal574 && sha256sum -c SHA256SUMS)
node tests/slot.mjs build/controlf200 --testnet
node tests/slot.mjs build/rehearsal574 --testnet --studio-review
node tests/publisher-installation.mjs
```

| Image | Parts | Ordered references | Request | SHA256SUMS |
| --- | ---: | --- | --- | --- |
| [f200541f](f200541f/ordered-slot-review.json) | 220 | 6f9d4bb1 | 5ef3fdc3 | 6d4f63ef |
| [574b3a3e](574b3a3e/slot-review-report.json) | 221 | b0db0741 | e7f78247 | 112b7e29 |

The linked reports record full digests. Both runs used fresh workers for
the sealed draft and reload. Damaged storage failed closed. Restoring the
snapshot recovered the draft and spent recovery state. No ledger bypasses
occurred. Both builds of the replacement were byte-identical. Only the
two fixed pins in the packaged entry change for this offline rehearsal.
The operator entry, request and installation verifier remain pinned to
f200541f. No replacement installation or stable change was requested.

#### Queue regression on 574b3a3e

Use head-coverage.json and STABLE from the earlier queue recovery test.

```sh
node --max-old-space-size=2900 tests/staging-inventory.mjs \
  --bundle build/publisher-studio-review.json --studio-review --private-storage \
  --queue-faults --compact-review "$STABLE/verifier/stable-release.mjs" \
  --evidence build/private-reviewed.json
```

[Both engine results](574b3a3e/private-cold.json) agree exactly with the
earlier 433e8309 control, including all 19 cases and resumable upload.
One full-size proposal persisted across the private SQLite reopen. The
independent reader covered all 398 records, including 221 bundle parts.
Every refused proposal left the active revision unchanged with no candidate
write. Three oversized direct fixture insertions on each engine still
stop at the storage limit. No hosted or approval operation was exercised.

### Named lifecycle on the Studio review package

Use #17 at 3806df10 for LIFECYCLE as above, with the 112b7e29 package.

```sh
CHROMIUM=/usr/bin/chromium node --expose-gc --max-old-space-size=2400 tests/publisher-lifecycle.mjs --studio-review "$LIFECYCLE" --slot build/rehearsal574 --lifecycle-model
```

The [574b3a3e run](574b3a3e/slot-lifecycle.json) checked all 221 ordered
references against b0db0741 before exercising ten transitions and seven
paired browser and MCP observations. Three cold opens returned 202 ledger
headers and recorded 14 writes on the disposable SQLite ledger. Both
session checks produced the same result with nine refusals each. Restart
of the retired instance failed and the peer stayed unchanged. The process
exited successfully. This rehearsal leaves the hosted check open.

### Studio package worker and recovery

```sh
export CHROMIUM=/usr/bin/chromium
for mode in '' --publisher-editor --publisher-selection --publisher-recovery
do
  node --expose-gc --max-old-space-size=2600 tests/publisher-worker.mjs --studio-review --slot build/rehearsal574 $mode
done
```

Two [native worker sessions](574b3a3e/slot-worker-report.json) each discovered
33 tools, reopened a sealed revision and reproduced all 8,360,295 bytes.
The [graphical editor](574b3a3e/slot-editor-report.json) previewed a title
edit without a ledger write. [Selection](574b3a3e/slot-selection-report.json)
executed distinct Alpha and Beta instances. [Recovery](574b3a3e/slot-recovery-report.json)
opened five workers. Only the active complete package matched the installation.
Staging and an interrupted chunk set retained the parent, and restoring
the parent removed access to the candidate. The archived parent did not
recognize the disposable directory. These checks use the isolated resolver,
with no hosted installation or operator pin change.

### Receipt compatibility across packages

Run `node tests/publisher-installation.mjs` and
`node tests/installation-pair.mjs controlf200` with the f200541f package
in build/controlf200 and the Studio package in build/rehearsal574.
The pair test compares each canonical request to its packaged file and
pinned request digest. Disposable fields match their respective package
only. Swapping the request, bundle, entry point or entire field set fails
in both directions. The comparison returns no installation or ledger.

The operator verifier still accepts only its original image and requires
the independently supplied digest of the receipt. Both cross-package
attempts and a consistent rehearsal fixture on 574b3a3e fail. All 16 prior
negative checks still pass. The tests save no receipt. A change of installed
package requires matching operator evidence and coordinated consumer pins.

### Isolated MCP authorization discovery

The 112b7e29 package still advertises stable for OAuth discovery. Keep it
as an isolated regression control only. From build/dispatch-model, after
building that package and the 574b3a3e image, run

```sh
node tests/slot-oauth.mjs build/rehearsal574 --legacy-control
node bootstrap/isolated-oauth.mjs
node bootstrap/package-slot.mjs build/auth-v2 --isolated-oauth
node tests/slot-oauth.mjs build/auth-v2
cmp build/slot-oauth-report.json ../../docs/evidence/isolated-oauth.json
```

The first run observes stable references twice. The isolated compiler
experiment changes the OAuth model, resource checks, authorization,
exchange, ingress and challenge metadata on a separate d404262a image.
Its own emitted kernel reproduces the bytes. The reviewed origin for this
fixture is https://bridge.test and the client is its self-client. The
unsigned request 5619c6ac pins origin, client, redirect and resource.
The packaged entry requires the matching authorization binding and a
public Ed25519 key. OpenID discovery stays disabled because the existing
issuer contract is stable-specific. Production metadata and operator
receipt pins are unchanged.

The [three opens](isolated-oauth.json) cover nine disabled paths and two
enabled sessions. Five mismatched configurations failed. Two disposable
directory identities completed PKCE exchanges, refused repeated codes,
and retained separate who_am_i subjects on a cold worker. Both rejected
the stable resource. No workspace ledger writes occurred. This uses the
actual isolated kernel with fixture credentials and locally supplied
signed records. It does not establish a deployed issuer or the two
live ChatGPT authorizations required by J-28.

### Isolated cross-OS identity peer

```sh
node bootstrap/isolated-oauth.mjs --peer
node bootstrap/package-slot.mjs build/peer-v2 --peer
node tests/slot-oauth.mjs build/peer-v2 --peer
CHROMIUM=/usr/bin/chromium node tests/slot-peer.mjs build/peer-v2 --browser
```

The first compiler projects the isolated audience check. Its successor
uses the matching interop policy and reproduces b8160a92. The unsigned
a64a393c request names PRISM_IDENTITY_PEER, the bridge.test audience and
the projection route. Package c42ff659 admits only that identity route
when authorization is configured. The stable OpenID issuer remains
unavailable. The [OAuth checks](slot-peer-report.json) still pass.

The [projection exercise](slot-peer-projections.json) uses one local
enrollment write and three independently keyed authority processes on
loopback. It checks the namespace, local, peer and namespace signatures
against the challenge, holder and isolated audience. Two fresh workers
and Chromium contexts saw the same enrolled holder. Anonymous requests
returned 401, a missing binding returned 503, and holder, expiration,
signer and revocation faults returned 403 on each worker. Header counts
may vary with browser refreshes. No live account, endpoint or release
authorization is represented.

### Shared installation request for a reviewed Testnet origin

The publisher supplies the HTTPS origin, peer audience and public client
metadata in the format of tests/review-origin.json. The audience must
match the isolated origin. Discovery, the registered client and the MCP
resource stay on that origin. Keep all secrets outside this model.
The two examples use reserved test domains and disposable accounts.

From build/dispatch-model, after producing publisher-studio-review.json,
run the following regression. For an actual installation, obtain the
reviewed model, image and request digests independently. Inspect the
unsigned request before packaging. The first package command prints
the request and its digest without creating a directory.

```sh
model=tests/review-origin.json
m=8829fb49d2aeab4b7460cd7739fa1db7dac3660ee42228f67af85dee5f07f10c
image=build/review-slot.json
i=6dec2709385b40d13271df05cbdcbcbff8735a12accbd8e0c424747ee38f6998
r=4c17b0b1c16116b106db41cd6f18c98e9dacdc9dd28ca4dfa2b922a706715672
node bootstrap/isolated-oauth.mjs --model "$model" "$m" "$image"
node bootstrap/package-slot.mjs build/review-v2 --model "$model" "$m" "$image" "$i"
node bootstrap/package-slot.mjs build/review-v2 --model "$model" "$m" "$image" "$i" "$r"
node tests/slot-oauth.mjs build/review-v2 --alternate
node tests/modeled-installation.mjs
```

For #27, #30, #34 and #46 use verifier/publisher-installation.mjs
`modeledRequest(imageBytes,modelBytes,pins)` and
`verifyModeledInstallation(imageBytes,modelBytes,pins,receiptBytes,trustedReceiptSha256)`.
Supply modelSha256, imageSha256 and requestSha256 in pins. Authenticate the
receipt digest independently of the slot. Verify the package manifest
before loading any code. The old verifyInstallation pin remains unchanged.

[Alternate OAuth run](alternate-origin.json) exercised three opens,
two subjects and four ledger headers with zero ledger writes.
The 14 negative controls include cross-origin receipts, swapped models,
a foreign audience and stable origin. The original --peer still builds
b8160a92 and retains the previous discovery results. Neither fixture
identifies an actual publisher deployment. External OpenID remains disabled.

### One verified installation for enrollment and named Testnets

Use the same reviewed inputs as the browser recorder. Export
`PRISM_TESTNET_MODEL` and `PRISM_TESTNET_IMAGE` as file paths, plus
`PRISM_MODEL_PIN`, `PRISM_IMAGE_PIN` and `PRISM_REQUEST_PIN` from the
independent review. Export `PRISM_RECEIPT_PIN` using the current digest
authenticated by the Foundation operator independently of the slot.
Keep the receipt and the new output file outside the checkout.

```sh
node tests/publisher-installation.mjs --model "$RECEIPT_PATH" "$VERIFIED_PATH"
```

The command runs offline and writes the verified origin, image, receipt
and ledger identity to a new private file. It never installs a worker
or issues an operator receipt. Use that same file as `--installation`
in the enrollment and named Testnet runners. Supply the exact origin from
the verified result and the source digest from the reviewed image manifest
for the named Testnet run. Reverify after a slot or image change. Keep the
existing historical command for the original operator package.

### Ledger-bound discovery

The v2 directories package the same images and requests with an updated
OAuth wrapper. The wrapper snapshots the ledger identity used by the
inner slot for its database and startup ping. Successful JWKS responses
carry that identity and disable caching. Each enabled open now verifies
all seven discovery headers in addition to the four counted MCP headers.
The manifests are c6e14abb (OAuth), 0638f7a9 (peer) and 69fb0b5b
(alternate). verifyModeledInstallation returns origin from the checked
request alongside the verified ledger for downstream origin checks.

### Isolated OpenID issuer with full discovery

An optional openid section on the reviewed Testnet origin model enables
a separate issuer package. Its clients array contains client_id,
redirect_uri and algorithm for each reviewed client. Its keys array
contains only the RS256 and EdDSA public JWKs in that order, each with
use sig and kid derived as issuer- followed by the SHA-256 of its public
SPKI DER. See tests/issuer-slot.mjs for construction. The model, image
and request review procedure above still applies. The verified result
also supplies jwksSha256 for the #34 replay.

The compiler projects the same isolated policy into the host guard,
issuer, protocol discovery and JWKS. Startup requires nonextractable
holder key pairs in options.openid.keys indexed by algorithm. It checks
their public halves against the pinned request and verifies a fresh
signature from each private half. Client selection comes from the request.
Never include private keys in the package. The inner slot retains the
ledger check and isolated storage. Packages without the optional section
keep the previous OpenID refusal.

Run with RELEASE set to #34 at 14cdc1b's absolute build/dispatch-model
directory, or omit the last argument to run just the issuer checks.

```sh
CHROMIUM=/usr/bin/chromium node tests/issuer-slot.mjs "$RELEASE"
```

Each run creates a temporary package with fresh public keys. A foreign
origin, absent keys, unrelated keys and a mismatched private half fail.
Two opens each matched the four documents to project_oauth. Each of
#34's two captures observed eight calls across MJ-19, MJ-20 and MJ-48
and rejected two ledger substitutions. Both Chromium consent flows
verified signed ID tokens and matching user info after cold reopen.
Wrong verifier, repeated code and ID token as bearer failed for both.
These are local controls. They supply no external provider credentials,
publisher receipt or real ChatGPT grant.
