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

### Hosted two-generation operator driver (`--operator` / `--self-test`)

[`tests/self-generation-hosted.mjs`](../../build/dispatch-model/tests/self-generation-hosted.mjs) and [`verifier/self-generation-hosted.mjs`](../../build/dispatch-model/verifier/self-generation-hosted.mjs) provide a config-driven hosted launcher while preserving the default read-only `tools/list` preflight, `tests/self-generation.mjs`, `tests/self-generation-publisher.mjs`, and `verifier/publisher-review.mjs` untouched.

- **Operator schema (`prism.self-generation.operator.v1`)**: mode-`0600` file strictly outside the checkout supplying `installation` (`origin`, `imageSha256`, `receiptSha256`, optional `entryPointSha256`, optional `#35` package pins `slotSha256` / `requestSha256` / `packageManifestSha256`, and `ledger`), `trustedRoot`, `expectedSource`, `testnetName`, immutable `lineageReference` and `assemblerReference`, an existing non-empty `browserProfile` outside the checkout, `draftKey`, delegated `agent` (`keyFile` or `token`), separate `reviewer` (`subject`, `keyFile` or `token`, `directoryFile`, `receiptFile`, optional `reviewerCheckout`), `privateHandoff`, and optional `expectedOwner`.
- **Execution flow**: (1) anonymous `tools/list` probe checking `x-prism-ledger` before any credentials are sent; (2) Node `--permission`-sandboxed `author` agent (`tests/self-generation-agent.mjs`, rejecting `prism.uor.foundation` and `*.workers.dev`); (3) Playwright Chromium reopen and Testnet start on the existing signed-in profile with `#17`-style reconnect/custody guards; (4) fresh `extend` agent checking parent refusals, child compile, upgrade, `TESTNET_HEAD_CHANGED`, and rollback; (5) browser `page.reload()` reconnect, readback, and graphical run; (6) `#31` independent reviewer replay via `runIndependentReviews` (`0` ledger writes, `0` working files); (7) redacted `prism.self-generation.journey.v1` record + `prepareHostedSelfGeneration` (and `reviewHostedSelfGeneration` when `--envelope` is passed) with `assertHostedNoLeaks` checks and mode-`0600` private handoff outside the repo.
- **Local rehearsal (`--self-test`)**: verifies all 16 config/custody/origin/leak refusals, wrong-ledger anonymous probe (`0` credentialed requests), redirect refusal, wrong-owner custody refusal, and the full end-to-end loopback + Chromium two-generation flow with separate maintainer signature verification. No publisher was contacted; hosted acceptance still awaits a live `#35` installation.

```sh
node tests/self-generation-hosted.mjs --self-test
node tests/self-generation-hosted.mjs --operator /path/outside/repo/operator.json --out build/hosted-report.json
```
