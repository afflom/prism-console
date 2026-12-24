# Two compiler generations (PR #36)

**This is a fixture run. The hosted acceptance test is still open.** It used a disposable account, disposable keys and an in-memory ledger on 22 December 2026, with Node.js 24.19.0 and Chrome 159 on Windows. No publisher record was read or written. The [full record](self-generation.json) holds key fingerprints, shortened references and results.

| Distribution | SHA-256 | Bytes | Functions | Default chunk width |
| --- | --- | ---: | ---: | ---: |
| Reviewed root | `41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d` | | | |
| Installed manager (parent) | `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd` | 8,359,128 | 830 | 46,000 |
| First child | `eb11f17a947e5ce853978505580c1e799e8ff93f2971dc2d76273bf1fa846914` | 8,360,798 | 831 | 32,768 |
| Second revision | `9f61ff2f441860b5807e33e6590bf6808da2caad46e9f25b92b9ae65773a0c07` | 8,361,700 | 832 | 24,576 |

The chunk width applies to `/artifacts/prism-workspace-source.json` when a request names no width.

## 1. A new definition, reopened graphically

The account enrolled, then delegated an agent and a reviewer, each with its own key. The agent read the installed model through MCP and saved one private revision with two edits. The first names a new compiler record, `CompilerIdentity`, and routes the inherited `BuildLineage` record through it. The second replaces the body of the inherited `compiler.chunks` rule.

A cold worker then served a fresh Chrome profile. After signing in with the account key, the browser restored the revision from its reference, showed the same edits and compiled the first child. The browser provisioned that child as a named Testnet and started it.

## 2. The running child compiles the next change

The agent signed in again as a new process, with only its own key and the revision reference. Its second change extracts `KernelIdentity` from `CompilerIdentity` and edits the width inside the rule body it had added.

| Compiler | Second change | Result |
| --- | --- | --- |
| Installed manager | New record alone, or both edits | `STALE_PROJECTION_TARGET` |
| Installed manager | Width edit alone | `INVALID_PROJECTION_PATH` |
| Running first child | Both edits | Second revision |

The manager can still replay the complete edit history, which is how it reopens a saved revision. It cannot apply the second change without the first.

The agent could read its own two script files, the npm packages and its own key. Node's permission model blocked every other file. Its requests contained no account key and no trusted digest. The agent is a script with a fixed intent, so this run does not test a language model's judgement.

## 3. Independent rebuild, both engines and recovery

The reviewer ran in an empty directory from a package without an installation, candidate, model edit or report. It started from the root digest and private references, recovered the manager's history, and rebuilt both distributions with the pinned assembler. Both matched the bytes Prism returned. For the second, it also asked the running Testnet to compile the change again and compared those bytes. It wrote nothing to the ledger.

Native and portable engines each repeated the chain without the ledger and produced the same digests. The default width changed as shown above. Requests for another file or an explicit width behaved as before. Staging passed 86 checks per engine on each child.

The agent upgraded the Testnet to the second revision, was refused when it used the old head, and rolled back. MCP and a reloaded browser session then ran the first child's exact bundle and kernel at the same head.

The [verifier](../../build/dispatch-model/verifier/self-generation.mjs) checks these conditions across all five records. It refused 23 altered copies, including this record relabeled as a publisher run.

## Reproduce

Run from `build/dispatch-model` after the [contributor build and dependency installation](../../README.md#reproduce-the-contributor-build). The journey takes about four minutes and must finish first. The four commands after it are independent and can run in parallel, at up to about 3 GB each.

```sh
CHROMIUM=/usr/bin/chromium node --expose-gc --max-old-space-size=2400 tests/self-generation.mjs

node --expose-gc --max-old-space-size=2400 tests/self-generation-review.mjs first
node --expose-gc --max-old-space-size=2400 tests/self-generation-review.mjs second
node --max-old-space-size=2400 tests/self-generation-engines.mjs native
node --max-old-space-size=2400 tests/self-generation-engines.mjs portable

node tests/self-generation-report.mjs
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/self-generation-first.json
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/self-generation-second.json
```

The journey writes disposable reviewer credentials to the ignored file `build/self-generation-session.json`.

## Why this record cannot pass as a hosted run

`reviewSelfGeneration` accepts only a fixture record. A publisher run must pass `reviewHostedSelfGeneration` in the same verifier, which takes the operator's separately verified inputs and refuses a record that carries its own. It reuses the certificate, receipt and signature checks from #31 and requires that:

- the authenticated installation receipt names this manager, its entry point and one ledger
- the agent, the browser and both reviewer sessions each observed that ledger on that installation
- both rebuilt digests match the journey and both engines
- the certified reviewer is the one who rebuilt them, and signed the whole record

The [test](../../build/dispatch-model/tests/self-generation-publisher.mjs) uses a made-up key, certificate, receipt and ledger, and contacts no publisher. It refuses the relabeled fixture and 25 other altered cases. Raw receipts stay outside the record, which holds only observed digests.

```sh
node --test tests/self-generation-publisher.mjs
```

## What the hosted run still needs

`node tests/self-generation-hosted.mjs` sends anonymous, read-only discovery requests to the public endpoint. On 22 December 2026 at 19:28 UTC, version 1.51.0 did not offer `rebuild_workspace`, `save_revision`, `open_revision` or `run_testnet`. The hosted run needs:

- an isolated publisher installation with those operations and private storage, from #35
- the hosted named Testnet lifecycle from #17 and the reviewer workflow from #31
- an account owner to enroll and delegate the agent and reviewer keys
- a publisher-issued certificate for the reviewer key, and a hosted version of the journey that records the ledger each session observed

The agent script connects straight to the endpoint when its configuration has no `loopback` value. That path has not been exercised. Both children still fail release admission, as their parent does, and nothing here was signed, staged or activated.

## 4. Session recording and packaged-slot rehearsal

**This is an offline SQLite slot rehearsal. The hosted acceptance test is still open.** The [session helper](../../build/dispatch-model/verifier/self-generation-session.mjs) adds ledger-checked connection wrappers, `#17`-style read-only protocol checks, outside-repo `0600` private handoff guards, and read-only MCP retrieval for both saved revisions without modifying `#31`'s independent rebuild verifiers.

- `createSessionConnection` probes `POST /mcp` (`tools/list`) anonymously before sending credentials, refuses redirects and the stable host, checks `x-prism-ledger` on every response through `observeSession`, and latches closed on the first mismatch.
- `tests/self-generation-agent.mjs` accepts an optional `expectedLedger` (with no `verifier/` imports), runs the same anonymous `tools/list` probe before sending credentials, latches closed on redirect or ledger mismatch, and returns `{ ledgerSha256, responses }` so `combineAgentSessions` aggregates both fresh agent sessions into the `agent` record.
- `writePrivateHandoff` / `readPrivateHandoff` keep full revision references, `draftKey`, and reviewer key material strictly outside the repository with mode `0600`, blocking in-tree paths, `..member` names, symlinks pointing back inside, and `0644` files.
- `retrieveAndVerifyGeneration` uses an allowlisted read-only MCP session (`who_am_i`, `prism_compile.rebuild_workspace`, `prism_workspace_draft.{open_revision,list,run_testnet}`) to retrieve and verify each saved revision with zero ledger writes.

The [packaged slot record](self-generation-slot.json) rehearsed the full chain against `#35`'s `574b3a3e` package (`SHA256SUMS` `112b7e2915bbf7d9028b97151b28a53ae594c47aacccc8440d4d2470d6ce1f7f`) using Node.js `v22.23.2`, Chrome `151.0.7922.34`, disposable keys, an offline signed DNS + Rekor resolver (`3,133` reads, `0` escaped reads), and a single SQLite ledger across seven cold `slot.mjs` worker opens:

| Stage / Session | Recorded responses | Observed bundle SHA-256 | Kernel SHA-256 | Ledger writes |
| --- | ---: | --- | --- | ---: |
| `agent` (2 fresh `--permission` runs) | 25 | manager `574b3a3e` (parent refusals: 3) | `78614c1c` | — |
| `browser` (fresh Chrome profile + reload) | 28 | first `085a69f0664d46457d97c54a9e76358988d54cf84e31960e5bf7eb5bf002bee3` | `2275903c3f4d3d83b00337f9c94d0a567122c72ef93fa41b6ae24e104e9a8955` | — |
| `first-review` (MCP retrieval) | 5 | `085a69f0664d46457d97c54a9e76358988d54cf84e31960e5bf7eb5bf002bee3` (8,361,969 B, 42 assets) | `2275903c3f4d3d83b00337f9c94d0a567122c72ef93fa41b6ae24e104e9a8955` | 0 |
| `second-review` (MCP retrieval + Testnet replay) | 7 | `11879d1d2e29de7dabb353a94e9e9b7577a3e7f6dd379f100865c0eb60996a91` (8,362,867 B, 42 assets) | `02e73ecb42e430f63f3c44415701acd30f8e74920f3deef06dc28a3e4f40d2ca` | 0 |

Total SQLite writes across enrollment, delegation, both revisions, and Testnet transitions were `8`; both reviewer sessions wrote `0`. The `#17`-style protocol check passed and refused `9` in-memory fault mutations. Both retrieved bundles match the independent native/portable engine comparison targets (`085a69f0` and `11879d1d`). `hostedInstallationVerified` and `releaseReady` remain `false`.

```sh
node --test tests/self-generation-session.mjs
node --expose-gc --max-old-space-size=2400 tests/self-generation-session.mjs \
  --slot /path/to/verified-slot \
  --private-dir /path/outside/repo \
  --out ../../docs/evidence/self-generation-slot.json
```

### Independent `#31` reviewer replay (`--independent-review`)

`agentAllowPaths` resolves both logical and real paths for `--allow-fs-read` so symlinked `node_modules` directories outside the checkout work under Node `--permission`. Passing `--independent-review /path/to/pr31/build/dispatch-model` connects both read-only saved references to `#31`'s `readerPackage` and `reviewWith` (with the frozen `wasm-tools` `1.258.0` assembler stored privately and passed via `--assembler`, optional `--trusted-root` and `--lineage`, zero reviewer writes, recovered-head reconfirmation selecting the first child, and all real references/heads redacted from the output).

The [independent slot record](self-generation-independent-slot.json) ran against `#35`'s pinned `f200541f` package (`SHA256SUMS` `6d4f63efd243b6b1d592ae5d4107a4a3c0d1c74b9b9a5ee155d02e8ba35bfd99`) and `#31@0d6e764e` (`readerPackageFiles: 240`, empty working directory, 9 cold slot opens, 4,013 resolver reads, `0` escaped reads):

| Session | Responses | Independently rebuilt bundle SHA-256 | Kernel SHA-256 | Functions / Ops | Ledger writes |
| --- | ---: | --- | --- | --- | ---: |
| `agent` | 25 | manager `f200541f` (3 parent refusals) | — | — | — |
| `browser` | 28 | first `adfadb5e859b253edb98bfd489a0ee61c31ca8daf8df82a277610ab1db50cb66` | `23da8c3fcfc0f9d84f4253b699bda9f8db956cef961451b3a600ceff2af772f9` | — | — |
| `first-review` (`#31` `reviewWith`) | 123 | `adfadb5e859b253edb98bfd489a0ee61c31ca8daf8df82a277610ab1db50cb66` (8,358,638 B, 42 assets) | `23da8c3fcfc0f9d84f4253b699bda9f8db956cef961451b3a600ceff2af772f9` | 831 / 2 | 0 |
| `second-review` (`#31` `reviewWith`) | 128 | `4253ec16f4dca2ce484cdf47a248356664d47c64fa4d3629103f11c2c16209d4` (8,359,540 B, 42 assets) | `818e35ea1b8f46bbee0186308a3a3d18441eaa8e92a88c0b3bfb9706a409d90d` | 832 / 4 | 0 |

Both independent builds retrieved the frozen assembler (`d026a5725b9ce99ac0c3a5540830f49ced20394d1972acc72f6c886472ca85e5`, `117` private `get_artifact` reads per generation), verified `bundleSha256 === returnedSha256`, confirmed `recordBindings` (`CompilerIdentity`, `KernelIdentity`), and reconfirmed the recovered head (`bdce40c9b3c021c3`, `Running`) still selects the first child (`blake3:74c0525fced7421a2bef3b40eecc3a52e29a024b12442105bc51adc54099b948`). Once `#31` accepts `574b3a3e`'s lexical map, the same command checks targets `085a69f0` and `11879d1d`. `hostedInstallationVerified` and `releaseReady` remain `false`.

```sh
node --expose-gc --max-old-space-size=2400 tests/self-generation-session.mjs \
  --slot /path/to/verified-slot \
  --independent-review /path/to/pr31/build/dispatch-model \
  --private-dir /path/outside/repo \
  --out ../../docs/evidence/self-generation-independent-slot.json
```

### Hosted two-generation operator driver (`--operator` / `--verify` / `--self-test`)

[`tests/self-generation-hosted.mjs`](../../build/dispatch-model/tests/self-generation-hosted.mjs) and [`verifier/self-generation-hosted.mjs`](../../build/dispatch-model/verifier/self-generation-hosted.mjs) provide a config-driven hosted launcher while preserving the default read-only `tools/list` preflight, `tests/self-generation.mjs`, `tests/self-generation-publisher.mjs`, and `verifier/publisher-review.mjs` untouched.

- **Pre-write validation & operator schema (`prism.self-generation.operator.v1`)**: mode-`0600` file strictly outside the checkout. `loadHostedOperatorConfig` validates `installation` (`origin`, `imageSha256`, `receiptSha256`, optional `entryPointSha256`—recovered from the authenticated `receiptFile` so unmodified `#35` `verifyModeledInstallation` output works directly, and compared if explicitly supplied—optional `#35` package pins `slotSha256` / `requestSha256` / `packageManifestSha256`, and `ledger`), `trustedRoot`, `expectedSource`, `testnetName`, immutable `assemblerReference` (and optional `lineageReference` when `trustedRoot === installation.imageSha256`), existing non-empty `browserProfile` outside the checkout, `draftKey`, delegated `agent` (`keyFile` or `token`), separate `reviewer` (`subject`, delegated `keyFile` or `token`, `directoryFile`, `receiptFile`, required `reviewerCheckout` for `--operator`), `privateHandoff`, and optional `expectedOwner`. Receipt digest, entry point, maintainer directory certificate, and `#31` `independent-review-session.mjs` are all checked **before any network write**.
- **Real `#31` reader & dual-engine wiring**: `--operator` captures `realFetch` before any fixture import, opens `#31`'s `readerPackage` + `remote` + `reviewWith` before the first write, enforces `x-prism-ledger` on all API/POST responses (letting static bundle assets load cleanly), binds actual verified `publicKeyRaw` fingerprints (owner via `who_am_i` / `execute_graphql { userAccount }` fallback; agent for both `keyFile` and OAuth `bearerToken`; reviewer signer from directory certificate), fetches the installed manager bundle read-only to run both `native` and `portable` `runEngineComparison()` (`tests/self-generation-engines.mjs`), executes the full two-generation Chromium + sandboxed agent flow, runs `runIndependentReviews` (`0` writes, `0` working files), writes redacted output + `signingRequest`, and saves mode-`0600` private handoff outside the repo.
- **Detached signature verification (`--verify`)**: `reviewHostedSelfGeneration` verifies a saved record against a separately signed maintainer envelope without re-running authoring or touching any Testnet.
- **Verified locally (isolated package, no publisher contacted)**:
  - `node tests/self-generation-hosted.mjs --self-test`: `configRefusals: 20` (including missing `reviewerCheckout`, mismatched explicit `entryPointSha256`, contributor/revoked cert, origin/leak guards), unmodified `#35` installation recovery of `entryPointSha256` from `receiptFile`, `0` credentialed requests on wrong-ledger probe, redirect refused, wrong-owner refused, verified `publicKeyRaw` fingerprints (owner, `keyFile` agent, OAuth `bearerToken` agent), detached `--verify` pass + tampered-record refusal.
  - Real end-to-end `--operator` + `--verify` CLI against packaged `#35` `f200541f` (`SHA256SUMS` `6d4f63ef…`) + SQLite ledger + real `#31@1fe7be1c` reader + separate `reviewerSigner` key + real `native`/`portable` engines: `first` `adfadb5e859b253edb98bfd489a0ee61c31ca8daf8df82a277610ab1db50cb66` (kernel `23da8c3f…`), `second` `4253ec16f4dca2ce484cdf47a248356664d47c64fa4d3629103f11c2c16209d4` (kernel `818e35ea…`), `defaultWidths: [46000, 32768, 24576]`, `writesDuringOp: 6`, `reviewerWrites: [0, 0]`, `writesDuringVerify: 0`, sessions `agent` (`27`), `browser` (`28`), `first-review` (`123`), `second-review` (`128`), `signatureVerified: true`, `releaseReady: false`.

```sh
node tests/self-generation-hosted.mjs --self-test
node --max-old-space-size=2600 tests/self-generation-hosted.mjs --operator /path/outside/repo/operator.json --out build/hosted-report.json
node tests/self-generation-hosted.mjs --verify --operator /path/outside/repo/operator.json --record build/hosted-report.json --envelope /path/outside/repo/envelope.json
```

### Fresh account on a private HTTPS deployment

Use the same isolated origin and signed #35 installation throughout. Keep
a private directory outside every checkout (0700, files 0600). Set
`NODE_EXTRA_CA_CERTS` before starting Node to the independently pinned
public PEM CA bundle if the deployment needs one. The hosted agent gets
only a private snapshot of those public certificates in its environment.
Its configuration and intent travel on stdin. The normal system roots
and TLS hostname checks still apply. The installation and ledger checks
remain necessary even when TLS succeeds.

1. Enroll through #10 in a fresh persistent Chromium profile. Keep that
   directory as browserProfile. On reopening, compare the account URI
   and public key with enrollment and check the ledger before sending
   credentials. Retain the same owner through any #46 role change.
2. Generate two independent Ed25519 pairs in the private directory. For
   each pair save the private JWK to its own exclusive 0600 file. Set
   agent.keyFile and reviewer.keyFile to those absolute paths. Register
   only the public JWK x values through the owner's onboarding screen,
   using separate compiler and reviewer aliases. The #27 browser example
   uses onb-agent-alias-input, onb-agent-pk-input and onb-register-agent-btn.
   Confirm both grants are current contributors on that account. Keep
   the two grants active for this run. The full #27 revocation test
   deliberately ends with its own grant disabled.
3. In the retained browser open the workspace editor and refresh named
   Testnets. Follow #17 tests/named-hosted.mjs to obtain authorization
   and x-uor-draft-key in memory from that same origin's signed MCP
   request. Use the latter as draftKey. Never export the human's signing
   key or log headers, the browser profile or the resulting references.
4. Deposit the #31 assembler once under that owner. The following fragment
   runs inside the private operator process. Use the #35 verified ledger
   as identity, its origin and the trusted #31 dispatch-model directory
   for reviewRoot. Remove the Bearer prefix exactly once.

```js
const {createSessionConnection} = await import('./verifier/self-generation-session.mjs')
const {withWorkspaceSession} = await import(reviewRoot + '/verifier/workspace-evidence.mjs')
const {storeWorkspaceAssembler} = await import(reviewRoot + '/verifier/install-assembler.mjs')
const connection = createSessionConnection({step:'browser', origin, identity}, fetch)
const stored = await withWorkspaceSession(new URL('/mcp', origin),
  authorization.replace(/^Bearer /, ''), draftKey, connection.transport, storeWorkspaceAssembler)
operator.assemblerReference = stored.reference
```

Close the browser before running the hosted command against that same
profile. Choose an unused testnetName. Keep the operator file and handoff
private. Revoke the temporary grants when review is complete.

`node tests/agent-trust.mjs` exercises the actual sandbox against a
loopback HTTPS server. It checks the empty default environment and argv,
accepts the selected CA, and rejects an unrelated CA and a private key.
The request is an anonymous ledger probe.

### Modeled installations and the independent reader

For an on-demand modeled installation, add `originFiles` to the private
operator configuration. Give it exactly four absolute paths outside the
checkout. Use `base` for the original distribution, `model` for the origin
model, `request` for the installation request and `pins` for the independently
pinned hashes. The receipt comes from `reviewer.receiptFile`. The reader
checkout must support both `--origin` and `--component`.

The operator verifies the model, request, receipt, ledger and downloaded
manager before authoring. Each reader then receives the same origin inputs
and the private assembler reference, and must reproduce a nonempty component
alongside the distribution and kernel. Fixed-image reviews omit originFiles.
Keep both the operator output and detached envelope outside the checkout.
Only publish the verified digest and count summary.

The Chromium self-test passed 24 configuration refusals, including incomplete,
extra, in-checkout and symlinked origin inputs. All eleven session tests passed.

The isolated HTTPS operator run on dd10b701 with #31 at 2cd917e passed
detached verification on a fresh #35 installation. Its installation SHA-256
was `da2d4fde071672b2a253300bc369fa4433a314f07a0ebe904b30fcd6d5418231`.
The #10 profile was reopened and granted two distinct delegated keys.
The reviewer signature used a separate generated Testnet key. The operator
stored 116 assembler parts and checked both generations on two engines with
default widths 46000, 32768 and 24576. The verifier returned signatureVerified
true and releaseReady false. This isolated publisher ran behind loopback TLS
in a container without external networking. It conferred no public authority.

Starting with #31 at 9c2e05b, the pins file for dd10b701 must also carry
`"changes":["kept-audience","modeled-replay","separate-issuer"]`.

### Discovery from the compiler and private checkpoint

The [read-only preflight](combined-hosted-preflight.json) used initialize
and tools/list at the hosted endpoint. Version 1.51.0 advertised 29 tools.
The action lists omitted prism_compile.rebuild_workspace and the draft
actions save_revision, open_revision and run_testnet. No credential or
write was needed. To repeat the check from build/dispatch-model run
`node tests/self-generation-hosted.mjs --preflight`. Set NODE_USE_ENV_PROXY=1
when the host requires the environment proxy.

The agent now reads the named width binding in the returned chunk planner.
The second process looks up the policy binding in the privately reopened
operation. Its edit path is relative to the returned service expression.
The historical path is available only to comparison fixtures. The agent
read permissions exclude those fixtures, build outputs and model files.

```sh
node tests/chunk-policy-discovery.mjs
node --test tests/self-generation-session.mjs
CHROMIUM=/usr/bin/chromium node tests/self-generation-hosted.mjs --self-test
```

The first check uses build/combined-account-views.json. It moves the
planner and policy bindings, verifies the intended width in both layouts
and refuses nine malformed, missing or ambiguous inputs. Eleven session
tests passed. The local self-test exercised two generations and rejected
24 invalid configurations, redirects and the wrong owner. It sent zero
credentials to the wrong ledger. Its test signature does not constitute
a hosted generation or release receipt.

## Two generations on the combined issuer build

On 23 December 2026 a delegated contributor agent discovered the edit
locations in the installed model and reopened checkpoint. The browser
recovered the saved operations, provisioned a named testnet and started
the first child. A fresh agent process used that child to compile a
dependent change that the installed parent refused. It upgraded the
testnet, observed `TESTNET_HEAD_CHANGED` for a stale run request and rolled back.
After signing in again, Chromium ran the restored first kernel at the
new head. The test used disposable identities and an in-memory ledger.

Run from `build/dispatch-model` with the measured `build/issuer-transport.json`
and Playwright Chromium installed. Set `CHROMIUM` to use a specific executable.
The run used Node 22.23.2 and Chrome for Testing 151.0.7922.34 on Linux.

```sh
node --expose-gc --max-old-space-size=2640 tests/self-generation.mjs --issuer-transport
```

| Observation | Digest |
| --- | --- |
| Installed manager SHA-256 | `e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536` |
| First bundle SHA-256 | `3f3d103442af9bb8e6bfb4d6bf7f22fff12878d5a74442b481fa369a107dcfa7` |
| First and restored kernel SHA-256 | `a6b8c1ae07051daad4f229a45d6929294346668196b9856db80882ef63e605cc` |
| Second bundle BLAKE3 | `ad64d9e25e2555256406f7c3222184a336561a20f0291f01f4932504eb5cb283` |
| Second kernel SHA-256 | `cd8f65805951bec7b4b1d3d6e54490d29e201bf10fe5914e3bb3f63015730021` |

The same preflight used for hosted discovery ran in memory against
this manager in native and portable mode. Both reported version 1.52.0,
29 tools and all seven required actions. Removing only `rebuild_workspace`,
`save_revision`, `open_revision` and `run_testnet` from discovery made
both checks fail with those four omissions and the same tool count.

Both development options (`--issuer-transport` and `--combined-account-views`)
pin the starting bytes and report `releaseReady: false`. They skip the
historical fixture's lineage replay and never replace its evidence.
Run without an option for the original lineage check. Hosted persistence,
provider sign-in and publisher admission require separate evidence.

### Independent origin check for the combined installation

Use build/combined-live.json from #8 and build/publisher-combined-bound.json
from [the #27 procedure](https://github.com/afflom/prism-console/blob/cc45597/docs/evidence/browser-journeys.md#L855).
From build/dispatch-model run `node tests/combined-origin-assets.mjs`.

The verifier reads the trusted 6d0bb02f parent, the exact HTTPS origin
model and a separately pinned ledger adapter from the installation.
It checks the parent Wasm round trip, changes the modeled OAuth,
resource, peer and issuer data, relocates their string references and
reassembles with the packaged wasm-tools. It reproduces kernel e03df1cd
without importing the installed manager or using the installed kernel
as an input. It reconstructs the controller, worker, J-23 client and
manifests and compares all 42 assets and every byte of ed96eadf.
It rejects another origin, changed key discovery, source substitution,
a changed ledger adapter and a different kernel.

This check starts with a compiled parent. It proves the origin change
only. The separate #31 reviewer still requires source-level assembly of
the parent and private revisions. Its original gate is exercised as a
negative control. Neither a missing layout review nor a missing release
receipt is satisfied by the origin check.

### Cumulative operator edits on the isolated issuer transport

From build/dispatch-model use the e78f20a3 measurement and the
d5e40d05 installation in the #27 disposable issuer transport procedure.

```sh
node tests/combined-origin-assets.mjs --issuer-transport
node --max-old-space-size=2700 tests/combined-drafts.mjs
```

The origin check reproduces e3cd5975 and all 42 assets of d5e40d05.
It attributes all three JavaScript assets. Only the isolated review
accepts the bridge.test peer audience. It checks the rest of the
identity policy against the existing stable digest. A different
audience fails. The default review still rejects the isolated policy.

For each checkpoint the verifier starts again from e78f20a3. It
reconstructs the record extraction, caller, layouts and dependency,
checks the planner and width, and then applies the origin changes.
The second extraction must read the helper defined by the first.
The running compiler sees only the edits for its own generation.
The verifier sees the cumulative history. Eight malformed histories
cover missing, reordered and repeated steps, changed columns, a
different service, an unexpected width and another artifact.

| Added service | Default source width | Bundle | Kernel |
| --- | ---: | --- | --- |
| compiler.record.CompilerIdentity | 32768 | 0aab6c70 | cc54887a |
| compiler.record.KernelIdentity | 24576 | e2e594fb | 2cd71fc2 |

The packaging comparison uses the running compiler's Wasm for the two
drafts and a separately pinned ledger adapter. It cannot authorize a
signature. The independent source assembler must reproduce the kernels
before the operator can approve the installation and its successors.
[combined-assembly.md](combined-assembly.md) reproduces all three from
source and packages the same bytes.

### Offline HTTPS operator with a separate reader

Use a clean Linux checkout with Docker, Node 24, OpenSSL, certutil,
Playwright, Chromium at /usr/lib/chromium/chromium, and the locked
dependencies in build/dispatch-model/node_modules. Start from that
dispatch-model directory. Place the #8 issuer-transport.json and
[#27 isolated image](https://github.com/afflom/prism-console/blob/87af093/docs/evidence/browser-journeys.md#disposable-issuer-transport-for-the-operator-review)
publisher-issuer-transport-bound.json in build/. Use a local scratch
image with the Node 24 executable at /bin/node. One way to make it is

```sh
runner=$(mktemp -d)
cp "$(node -p 'process.execPath')" "$runner/node"
printf 'FROM scratch\nCOPY node /bin/node\nENV PATH=/bin\n' > "$runner/Dockerfile"
docker build --network none -t prism36-local:runner "$runner"
bash tests/isolated-operator.sh prism36-local:runner --preflight
bash tests/isolated-operator.sh prism36-local:runner
```

Each invocation uses three read-only snapshots of the committed
dispatch-model directory. Only the publisher snapshot receives the
two input images. Docker has no external network. The launcher creates
a one-day CA and a bridge.test leaf, trusts the CA in the disposable
browser and Node processes, and leaves the host trust store unchanged.
Only the leaf key enters the container. The launcher supplies read-only
Linux libraries, Chromium, fonts and dependencies. It requires neither
a mounted home directory nor an existing browser profile.

The short run checks the installation and ledger headers on initialize
and tools/list and verifies the request, receipt and assembled image.
The full run enrolls a new owner, grants two new keys through the
browser, deposits the assembler and starts the ordinary operator.
The reader uses the pinned image's separately reviewed adapter. For
the installation and each draft, it checks both record derivations,
reassembles the kernel from source and compares the entire packed image.
A test authority can sign only after the operator returns its request.
The second CLI invocation independently checks the detached envelope.
An error before either check completes is a failed run. The fixture
confers no public signing authority.

The isolated preflight reported 1.52.0 and 29 tools with all required
actions, including the four missing on stable. It independently verified
832 functions and 42 assets for d5e40d05 against the fresh ledger.
The [source assembly](combined-assembly.md) also reproduced the two
edited distributions without using a candidate kernel as input.

### Offline issuer operator result

The [redacted operator result](issuer-operator-isolated.json) comes from
a clean exit of the full command above at ea932c6. The fresh installation
d5e40d05 enrolled a disposable member and established separate compiler
and reviewer grants. The browser stored the assembler in 116 parts.
The two independent reads reconstructed 833 and 834 functions with 121
and 126 reads respectively and zero ledger writes during reconstruction.
The named Testnet restored the first kernel cc54887a and returned to
Running. Across the operator's four recorded sessions, 27, 28, 124 and
129 responses were checked. The detached test signature verified.
This result applies only to the isolated installation. The assembly
input e78f20a3 and d5e40d05 are distinct, as are both successors.
Neither publisher admission nor stable signing follows from this run.
