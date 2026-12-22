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
