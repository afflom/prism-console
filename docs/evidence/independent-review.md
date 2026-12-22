# Independent review from private references (PR #31)

**This is a fixture run. The hosted review is still open.** It used disposable accounts, disposable keys and an in-memory ledger on 22 December 2026, with Node.js 22.23.2 on Linux. No publisher was contacted. The [full record](independent-review.json) holds digests, call counts and shortened references.

**The standards report was measured afresh.** The pinned observer passed all 36 profiles, with none failed or unverified. See [where the reports came from](#where-the-reports-came-from).

## 1. Recovery and rebuild

Each reviewer process ran in an empty directory. Its package held the verifier, without an installation, candidate, model edit, report or assembler. It received the trusted root digest separately, then recovered the revisions, their ordered edits, the lineage and the assembler from private references.

| | First generation | Second generation |
| --- | --- | --- |
| Installed parent | `41a1919f…` (the trusted root) | `197b975a…` (the first generation) |
| Edits | 4 | 2, after 4 recovered from the lineage |
| Bundle SHA-256 | `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd` | `00717d97b74f9b714e7409ae1b6a56a147b09d3ebb698688daa3b54a7352658e` |
| Kernel SHA-256 | `e60b1251eb3fd632fb8f0bcc54691e4217d5228b8e94ba9f4c8d6f3cbc60896c` | `7b6edf99d697cd71ef4e9949537d0afc1a834ffe98d4f7abca34f32e004d3082` |
| Component SHA-256 | `abf7a79aa34fbb66a0827df9cc978a88ac99cb841bf975941cd6a6c5ce0cbc9c` | `0016e0bc59b6c5f53f1b6bc18e5df9ce69ee10fe2858a9dc3a965e4de3352cd5` |
| Files compared | 42 | 42 |
| Ledger writes | 60, all lineage archive parts | 0 |

The rebuilt bundle, kernel and component matched the bytes Prism returned. A fixture worker then loaded each returned bundle, and all 42 decoded files matched.

A running Testnet compiled the last edit of the second generation. The reviewer rebuilt that compiler too, compared its output with the independent build, and read the Testnet head before and after. A later session read the same head again.

The reviewer command has a new `--component` option for the component comparison. Its report now also names the parent source, resulting source and published parent revision.

## 2. Signed evidence

Four processes handled the evidence for the first generation: deposit, prepare, save and reopen. Only the deposit could read report files. The reviewer prepared the same signing request as the depositor. The reopened review matched the saved one and wrote nothing.

The signing key came from a reviewer certificate in the fixture's publisher directory. It is separate from the account owner's key and from the delegated key the reviewer uses to read private records.

The signature covers detached observations. It keeps the failed `runtime.accepted` capability check visible, and the bundle still fails release admission.

### Where the reports came from

One `factor-probes.mjs` run on this computer measured all of them: capability, issuer, passkey, rebuild provenance and standards. The record marks this `freshStandardsObservation: true`. The review sets that value only when the observer has left its archive of inputs and no note says that the reports were prepared another way.

The observer accepted these pinned executables by SHA-256:

| Tool | SHA-256 |
| --- | --- |
| Node.js 22.23.2 | `3517c2df0b2f8cd7f422b4b8450ef81c6889f08eb03e281d6de9079b15e6a327` |
| wasm-tools 1.258.0 | `ea93fb629a38fa65d7ee6e288dcdd550f6692c7ecfb5b245cce99e8942ebee02` |
| Wasmtime 48.0.1 | `cd6d245db24e65c4b7f2dbdff87834716621145d6cd4fcb63d82e51784154e28` |

The official wasm-tools and Wasmtime releases have different digests. [Both can be built from source](#build-the-pinned-tools).

The `afflom` integrator ran the same review separately and [posted its record](https://github.com/afflom/prism-console/pull/31#issuecomment-7971364099). It differs from this one only in values that depend on each run's disposable keys, such as shortened references and the Testnet head. An earlier run on Windows used a recorded standards report. It reproduced the same two generations and refusals.

## 3. Refusals

All 36 cases were refused without a ledger write. They called the reviewer package's own functions, and each altered input started from a reference that opens correctly.

| Kind | Cases | Examples |
| --- | ---: | --- |
| Changed input | 15 | Checkpoint edit, served file, component, each report, signed statement, lineage, moved Testnet head |
| Untrusted signer | 5 | Valid signature from an unlisted key, unlisted signature under the reviewer's name, revoked certificate |
| Substituted assembler | 4 | A complete sealed archive of a different module, a part altered in transit |
| Another account | 12 | Every kind of reference opened by another account, with and without the owner's draft key |

The [verifier](../../build/dispatch-model/verifier/independent-review.mjs) checks these conditions across all records. The report driver altered the record in 27 ways for each origin of the standards report, recorded and observed, and the verifier refused all 54 copies. The driver also confirms that each alteration changes its input. The recorded origin is synthetic here and only tests the verifier.

The verifier refuses the publisher label unless the operator separately supplies trusted publisher inputs. Nothing in a record can prove a publisher installation. See [the publisher check](#publisher-check).

## Reproduce

Run from `build/dispatch-model` after the [contributor build and dependency installation](../../README.md#reproduce-the-contributor-build). Use a checkout with LF line endings, because the reports bind the package files by digest.

With the three pinned executables first on `PATH`, and the Chromium that the locked Playwright expects, make a fresh set of reports:

```sh
node tests/factor-probes.mjs --workspace build/handoff-files-seed.json build/handoff-files-child.json --edits models/witness-catalog-authority.json --edits models/handoff-release-files.json issuer navigation onboarding transactions capability-replay factor-observe
```

Without the pinned tools, run the same command with only `issuer onboarding capability-replay`. Then supply a recorded standards report. The record then says `freshStandardsObservation: false`:

```sh
node tests/independent-review-observations.mjs <recorded-standards-report.json> "<its source>" --edits models/witness-catalog-authority.json --edits models/handoff-release-files.json
```

Then run the review. Commands within a group are independent and can run in parallel, at up to about 3 GB each.

```sh
node --expose-gc --max-old-space-size=2400 tests/independent-review.mjs setup

node --expose-gc --max-old-space-size=2400 tests/independent-review.mjs lineage
node --expose-gc --max-old-space-size=2400 tests/independent-review.mjs evidence

node --expose-gc --max-old-space-size=2400 tests/independent-review.mjs successor
node --expose-gc --max-old-space-size=2400 tests/independent-review.mjs reopen
node --expose-gc --max-old-space-size=2400 tests/independent-review-refusals.mjs build
node --expose-gc --max-old-space-size=2400 tests/independent-review-refusals.mjs distribution
node --expose-gc --max-old-space-size=2400 tests/independent-review-refusals.mjs assembler
node --expose-gc --max-old-space-size=2400 tests/independent-review-refusals.mjs evidence

node tests/independent-review-report.mjs
```

To judge the committed record again without repeating the review, run:

```sh
node tests/independent-review-report.mjs build/independent-review-report.json --record ../../docs/evidence/independent-review.json
```

Setup writes disposable credentials and full references to ignored files under `build/`.

### Build the pinned tools

Both source builds matched their pins with this setup:

- Rust 1.97.1 for `x86_64-unknown-linux-gnu`, without the `rust-src` component
- Debian 12 with GCC 12.2.0-14+deb12u1
- `CARGO_HOME=/usr/local/cargo` and `RUSTUP_HOME=/usr/local/rustup`

```sh
cargo install wasm-tools --version 1.258.0 --locked
```

Cargo normally builds in a temporary directory with a random name, and Wasmtime embeds that name. Use the name found in the pinned file:

```sh
cargo install wasmtime-cli --version 48.0.1 --locked --target-dir /tmp/cargo-installsaV8mX
```

Compare each digest with its pin before use. Never change a pin to fit a build.

## Publisher check

**This check has run on synthetic inputs only.** No publisher receipt or reviewer certificate exists yet, and no publisher was contacted.

[The check](../../build/dispatch-model/verifier/publisher-review.mjs) ties one release to the reviewer certificate and the observed installation. The operator supplies five inputs, verified over an independent authenticated channel and never taken from the record:

- the installation identity, in the format shared with #27, #34 and #35
- the installation receipt
- the publisher directory
- the reviewer's subject
- the reviewer command's output for this release, from a separate check of the signed reports

It then requires that:

- the receipt matches the digest in the identity, and names the reviewed release and the same ledger
- the installation's entry point is the translator in that release
- the directory has exactly one unrevoked certificate for the reviewer, issued by the publisher with a role the directory permits, and its key signed the observations
- the record's standards and capability results equal the separately checked ones
- all six reviewer sessions observed that ledger, and the second generation started from the reviewed release
- the standards report is fresh
- every capability check passes, or only `runtime.accepted` fails and stays visible
- the certified reviewer signed one statement over the release, certificate, receipt, ledger and full review record

Because of that signature, a matching replacement of the certificate or the installation is also refused. The [test](../../build/dispatch-model/tests/publisher-review.mjs) accepts two consistent sets, one with `runtime.accepted` failing and one with every check passing. It refuses 42 changed sets, each for its expected reason. It uses made-up keys, a made-up receipt and the committed fixture record relabeled in memory.

```sh
node --test tests/publisher-review.mjs
```

### Ledger of each session

The review stages now record which ledger answered each of the six reviewer sessions. One response without the expected `x-prism-ledger` header stops the session. **The ledger here is made up.** The builds in this fixture do not send that header, so the fixture worker adds a synthetic one. The results stay in ignored files under `build/` and do not enter the record.

A full fixture run on 22 December 2026 (Windows, Node.js 24.19.0) checked every response:

| Session | Responses |
| --- | ---: |
| lineage | 184 |
| deposit | 131 |
| prepare | 131 |
| save | 133 |
| reopen | 133 |
| successor | 189 |

The Linux run with fresh standards gave the same counts. Each run used new accounts and keys, and reproduced both generations and all 36 refusals. The report driver also refused a missing session, another ledger, another installation and a session without responses.

Set `PRISM_REVIEW_LEDGER` to an authenticated identity file to expect a named ledger. The fixture worker then adds no header. With such a file, the reopen stage stopped with `Worker ledger differs from installation` and stored nothing. The stages still call an in-process worker, so a hosted run also needs a transport to the publisher installation.

For the hosted run, add the recorded sessions to the record as `publisher.sessions`. Then prepare the statement, have the reviewer sign it, add the envelope to the record as `publisher.envelope`, and verify it:

```sh
node verifier/independent-review.mjs prepare <record> <trusted-identity> <trusted-receipt> <trusted-directory> <reviewer-subject> <trusted-revision-review>
```

```sh
node verifier/independent-review.mjs verify <record> <trusted-identity> <trusted-receipt> <trusted-directory> <reviewer-subject> <trusted-revision-review>
```

**A passing check is not release admission.** The result always says `releaseReady: false`.

**Receipt format:** #35 has agreed to use the receipt type and `bundleSha256` field below. No publisher has issued one yet. The check expects JSON with `type` (`prism.publisher.installation.v1`), `publisher`, `bundleSha256`, `entryPointSha256` and `ledgerSha256`, and allows more fields. The operator must confirm that the receipt is authentic. The check only compares its digest.

## What the hosted review still needs

- a publisher installation with private revisions, artifacts and named Testnets, from #35 and #17
- a reviewer certificate issued by the publisher, with its key held by the reviewer
- a fresh standards run for the release installed there, made with the pinned tools
- an authenticated installation receipt in the agreed format, and a transport that connects the review stages to that installation
