# Independent review from private references (PR #31)

## Installed review on 23 December 2026

The [redacted installation record](independent-installed.json) covers one
on-demand #35 deployment, its persistent SQL ledger and a disposable reviewer
with a separately provisioned certificate. The test origin was mapped to the
isolated loopback service. The publisher and installation authorities were
test authorities. No production account, stable deployment or human approval
was involved. The operator retained the private references and signing key.

The first reader recovered the ordered edit, compiler lineage, models and
116 assembler parts from the trusted dd10b701 installation. The installed
child matched its reconstruction (821b46ac). After verifying the child receipt
and the same ledger identity, the successor reader confirmed the Running
Testnet head twice and rebuilt 6d5171d3 with one additional edit. Both readers
started with empty working directories. Both complete bundles, including the
kernels, components and 42 served assets apiece, matched the returned bytes.

All 903 responses across six sessions were bound to the expected installation.
Lineage, deposit and signed save wrote 61, 8 and 2 entries respectively.
Preparation, signed reopen and successor review wrote zero. A separate reader
retrieved the observations for the final signature check. The verifier checked
both the saved evidence and the signed installation review. The fresh observer
passed 36 profiles with 79 negative cases. The capability report still fails
`runtime.accepted`, so both generations keep `releaseReady: false`.

On this isolated deployment the refusal driver rejected 15 changed inputs
(including a moved head), 12 account mismatches, four assembler substitutions
and five untrusted signers. SQL entry counts stayed constant during every
refused review. The deliberate changes used to set up those cases took place
outside the measured calls. See [the transition procedure](#rechecking-the-installation-across-a-transition).

## Earlier fixture run

**The following results describe the fixture.** It used disposable accounts, disposable keys and an in-memory ledger on 22 December 2026, with Node.js 22.23.2 on Linux. No publisher was contacted. The [full record](independent-review.json) holds digests, call counts and shortened references.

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
- the directory has exactly one unrevoked certificate for the reviewer, issued by the publisher to a maintainer. No other subject, even a revoked one, has the same key, and that key signed the observations
- the record's standards and capability results equal the separately checked ones
- all six reviewer sessions observed that ledger, and the second generation started from the reviewed release
- the standards report is fresh
- every capability check passes, or only `runtime.accepted` fails and stays visible
- the certified reviewer signed one statement over the release, certificate, receipt, ledger and full review record

Because of that signature, a matching replacement of the certificate or the installation is also refused. The [test](../../build/dispatch-model/tests/publisher-review.mjs) accepts two consistent sets, one with `runtime.accepted` failing and one with every check passing. It refuses 48 changed sets, each for its expected reason. It uses made-up keys, a made-up receipt and the committed fixture record relabeled in memory.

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

Set `PRISM_REVIEW_LEDGER` to an authenticated identity file to expect a named ledger. The fixture worker then adds no header. With such a file, the reopen stage stopped with `Worker ledger differs from installation` and stored nothing. The stages still call an in-process worker. [The connection below](#connection-to-a-separate-installation) replaces it for a hosted run.

### Connection to a separate installation

[The connection](../../build/dispatch-model/verifier/reviewer-connection.mjs) carries the reviewer's calls to one installation. The operator supplies the reviewed origin and the installation identity. The fixture's address and release digests are not used.

- It accepts one exact HTTPS origin and refuses the stable one.
- It first asks for the public tool list. The access token and draft key are sent only after the expected ledger answers.
- Every response must name that ledger. After another ledger or a redirect, it sends nothing more.

`remote()` in the [session helper](../../build/dispatch-model/tests/independent-review-session.mjs) gives the reviewer process this connection. The caller must pass the network function, because the fixtures replace the global one.

```sh
node --expose-gc --max-old-space-size=2400 tests/reviewer-connection.mjs --review
```

The [test](../../build/dispatch-model/tests/reviewer-connection.mjs) uses a local HTTP server for the refusals. With `--review`, a complete reviewer process also recovered and rebuilt the first generation over the connection. It gave the expected `197b975a…` bundle, 184 checked responses and 60 writes, as in the lineage session above.

### Review of the packaged Testnet image

The reviewer can now review edits to #35's isolated Testnet image, `f200541f6506ee6ee498f0af9d3e78f1ddbe520646674adc326b71ac68a1a63e`. **This was a local test. No hosted Testnet has been reviewed.** Any other installation is still refused, including the superseded `5195b768…`.

The image was first rebuilt here from [the publisher branch at `cead5183`](https://github.com/afflom/prism-console/blob/cead5183/docs/evidence/publisher-bridge.md#build-and-test-without-credentials). The image, the installation request (`5ef3fdc3…`) and the package manifest (`6d4f63ef…`) all matched their published digests.

The exact digest is the trusted input. The [image rules](../../build/dispatch-model/verifier/testnet-image.mjs) pin each function whose layout or kernel connections differ from `41a1919f…`. They do not review how the image was derived from its parent.

One difference changes where refusals happen. The earlier builds refused an unknown or empty operation, or an incomplete artifact list, before the signature check. This image refuses them in `ledger.admit`, after the signature check and before anything is written. The [ledger checks](../../build/dispatch-model/verifier/ledger.mjs) require each refusal there.

```sh
node --max-old-space-size=2400 tests/testnet-image-review.mjs <publisher-testnet.json>
```

The [test](../../build/dispatch-model/tests/testnet-image-review.mjs) applies edits with the image's own compiler. The independent assembler must then produce the same bytes:

| Edit | Bundle SHA-256 |
| --- | --- |
| None | `f200541f…` |
| Publisher page title | `c158847b…` |
| Remove an optional file | `2140d4c4…` |
| Add a page | `7e85d53b…` |
| Two lineage records | `f4978b9c…` |
| Records, title and page together | `a4e43b19…` |

It also refuses altered images, another title, an unsupported edit and invalid titles. Other kinds of edit have not been tested on this image.

The reviewer process then did the same over the connection. Run this in a checkout that contains both #31 and #35, after building the package:

```sh
node --expose-gc --max-old-space-size=2400 tests/reviewer-connection.mjs --testnet --slot build/slot
```

It recovered a private revision with three edits from the packaged worker and rebuilt it as `62ef31f0…`, with the component. All 124 responses named the package's ledger, and the reviewer wrote nothing. A reviewer that expected another ledger sent no credentials. Release admission still fails, as it does for both generations above.

### Review of the compact Testnet image

The reviewer also accepts the image with the compact release inventory from [#48](https://github.com/afflom/prism-console/pull/48), `317617dab225d793a044aa82001f9b759ab742914383cd6bf0ee7a7b2a7cc584`. This is the build that [#8](https://github.com/afflom/prism-console/pull/8) continues from. **This was a local test. The image was not packaged, hosted or connected to a ledger.** `f200541f…` keeps its own baseline of 830 functions. #48's other builds, such as `b9328836…`, are refused.

The image was rebuilt here with the pinned Node, from `dc37ea01…` in #35 at `cead5183`. Every step gave its published digest:

| Checkout | Steps in `build/dispatch-model/bootstrap` | Result |
| --- | --- | --- |
| #8 at `0c72064` | `account-display`, `account-labels`, `surface-client`, `surface-bindings`, `compact-integration`, `draft-signing` | `66341217…` |
| #27 at `8f641c0` | `account-observation` | `b4a459dd…` |
| #8 at `0c72064` | `staging-inventory`, `compact-scopes`, `compact-browser`, `compact-edge-scopes` | `96fe351c…` |
| #48 at `4e84543` | `head-coverage`, `compact-inventory` | `b9328836…` |
| #8 at `0c72064` | `compact-scopes --short` | `317617da…` |

The [image rules](../../build/dispatch-model/verifier/compact-image.mjs) are used only for this digest:

- **Baseline:** the image must have exactly 831 services, in the reviewed order and with the reviewed layouts. `admission.inventory` is the last, at slot 830. Authored services start at 831. A missing, extra, moved or changed service is refused.
- **Shortened names:** the image shortens the local names in 285 rules. The verifier restores [the original names](../../build/dispatch-model/verifier/compact-names.json) before it checks each rule against its existing pin. Shortening them again must give the exact installed rule.
- **Changed rules:** 15 rules differ from `f200541f…` or are new. Each is pinned by the digest of the whole rule.
- **Inventory behavior:** [separate checks](../../build/dispatch-model/verifier/compact-inventory.mjs) build a small release, submit it in compact form and answer each ledger read. The image accepts the exact ordered list. It refuses missing, repeated, moved, substituted or added records, a wrong digest, and any changed inline row. The same checks cover staging a release head and the countersignature report.

```sh
node --max-old-space-size=2600 tests/testnet-image-review.mjs <317617da image>
```

The independent assembler produced the same bytes as the image's own compiler:

| Edit | Bundle SHA-256 | Functions |
| --- | --- | --- |
| None | `317617da…` | 831 |
| Publisher page title | `9ebc4bfe…` | 831 |
| Remove an optional file | `addaed91…` | 831 |
| Add a page | `d89f7ae1…` | 831 |
| Two lineage records | `659777b0…` | 833 |
| Records, title and page together | `a8048069…` | 833 |

The image adds seven edit operations: `setDndLabel`, `setStreamsLabel`, `setUpdatesLabel`, `setAssistantsLabel`, `setSurfaceFormat`, `setDraftFrameLimit` and `setAccountReads`. The reviewer has no independent replay for them, so it refuses a release that uses one. The image's own compiler still reports `releaseReady: false`. Release admission was not run for this image.

### Review of the Studio Testnet image

The reviewer also accepts the replacement image proposed on [#35](https://github.com/afflom/prism-console/pull/35), `574b3a3e86670c20c8a132b7dc3a34cd826d56224df8d4ae915dddb9759d8660`. **This was a local test. The image was not hosted, and the package's ledger was a disposable local one.**

It was rebuilt here with the pinned Node, from `b4a459dd…` in the table above. Every step gave its published digest:

| Checkout | Steps in `build/dispatch-model/bootstrap` | Result |
| --- | --- | --- |
| #8 at `00b672d` | `studio-review` | `f123d41c…` |
| #8 at `00b672d` | `compact-scopes --lexical` | `4931d293…` |
| #35 at `0c72a14` | `testnet-ledger --studio-review` | `574b3a3e…` |

It has the same 831 services as `317617da…`. The verifier pins their order and layouts separately, and refuses either image's list for the other. After the original names are restored, seven rules differ:

- **Asset documents, controller and edit decision** carry the modeled handoff and two new edit operations. Each is pinned by the digest of the whole rule.
- **Four account responses** apply provider ownership: a provider identity can be linked to one account at a time. [Separate checks](../../build/dispatch-model/verifier/account-ownership.mjs) cover the provider proof, the ledger index lookup, the holder's latest record, unlinking, relinking and several identities in one request.

The modeled handoff keeps its relations and browser guards in tables. The test compares the code that applies them with the earlier code written out rule by rule. Both gave the same result in 192 relation cases and 860 guard cases.

```sh
node --max-old-space-size=2600 tests/testnet-image-review.mjs <574b3a3e image>
```

The independent assembler produced the same bytes as the image's own compiler. It also reproduced three releases that other pull requests published:

| Edit | Bundle SHA-256 | Functions |
| --- | --- | --- |
| None | `574b3a3e…` | 831 |
| Publisher page title | `15f008de…` | 831 |
| Remove an optional file | `ce6a594a…` | 831 |
| Add a page | `7adf99a5…` | 831 |
| Two lineage records | `80204cdd…` | 833 |
| Records, title and page together | `3d280e37…` | 833 |
| First child in [#36](https://github.com/afflom/prism-console/pull/36) | `085a69f0…` | 832 |
| Second child in #36 | `11879d1d…` | 833 |
| Handoff in [#30](https://github.com/afflom/prism-console/pull/30) | `bbe75866…` | 831 |

The reviewer process also ran against a local package of this image, with manifest `112b7e29…` as published on #35. Build it with `package-slot.mjs build/slot574 --studio-review`, then use the packaged worker command above with `--slot build/slot574`. The reviewer rebuilt a private revision with three edits as `055ecd81…`. All 124 responses named the package's ledger, and the reviewer wrote nothing. Release admission still fails.

**Known gap in the image:** the ownership rule refuses when the ledger index does not answer. But if the index lists records and the next request, which reads them, fails, the image treats the identity as unlinked and publishes the account. This happened for an error status, a missing reply and an unreadable body. The review confirms that the image matches its source, and does not hide or fix this. The corrected image below fixes it.

#### Fail-closed ownership review check

[`tests/account-ownership-review.mjs`](../../build/dispatch-model/tests/account-ownership-review.mjs) runs the existing 37 baseline ownership cases together with 26 additional fail-closed cases from [`verifier/account-ownership.mjs`](../../build/dispatch-model/verifier/account-ownership.mjs) (`failClosedExamples` / `inspectOwnershipFailClosed`), covering both proof branches (`first` and `latest`):

- 4 malformed/non-array 200 ledger-index replies on `response.accounts` (`{bad`, `{}`)
- 22 unavailable, malformed, empty, or incomplete second-read replies on `response.account` (HTTP 500, HTTP 503, `{}`, missing `results`, `{bad`, non-array `{}`, `[]`, `[{}]`, wrong `predicateType`, empty `handle`, empty `subject`)

Every case requires `IDENTITY_PROOF_REQUIRED`, an error matching `/ownership lookup failed/`, and `phase === 0`. The test loads any image through `printWat` and `openInspector` (shared from [`verifier/records.mjs`](../../build/dispatch-model/verifier/records.mjs)), leaving `574b3a3e` and all operator/reviewer pins unchanged. **Local fixture check only; no publisher was contacted.**

| Image | Origin | Baseline (37) | Fail-closed (26) | Result |
| --- | --- | ---: | ---: | --- |
| `574b3a3e…` | `#35@0c72a14` (baseline Studio) | 37 pass | 0 pass / 26 fail | Reproduces gap (`--expect-gap`) |
| `341c2a63…` | `#8@e660ef88` (`compact-scopes --lexical --ownership`) | 37 pass | 26 pass / 0 fail | Pass |
| `0305ecf7…` | `#35@2f614371` (`testnet-ledger --studio-ownership`) | 37 pass | 26 pass / 0 fail | Pass |

```sh
node tests/account-ownership-review.mjs <574b3a3e image> --expect-gap
node tests/account-ownership-review.mjs <341c2a63 image>
node tests/account-ownership-review.mjs <0305ecf7 image>
```

The edit operations `setReviewPartLimit` and `setStudioPaths` have no independent replay, so they are refused with the seven above.

### Review of the corrected Studio image

[#8](https://github.com/afflom/prism-console/pull/8) fixed that gap. The reviewer accepts the corrected image, `0305ecf7e058ede36374239da387b76aaec7fafdb14e84d2d23d4a40509f1d7d`, as a third Studio-family build with its own pins. `574b3a3e…` keeps its earlier pins and its documented gap. **This was a local test. The image was not hosted.**

| Checkout | Steps in `build/dispatch-model/bootstrap` | Result |
| --- | --- | --- |
| #8 at `e660ef8` | `studio-paths --ownership` | `ec60d712…` |
| #8 at `e660ef8` | `compact-scopes --lexical --ownership` | `341c2a63…` |
| #35 at `5d4da40` | `testnet-ledger --studio-ownership` | `0305ecf7…` |

Only two rules differ from `574b3a3e…`, `response.accounts` and `response.account`. For this image, the full review requires the 26 cases of the [fail-closed check](#fail-closed-ownership-review-check) above and 28 more: replies without a result or body, other JSON types, records without an account, and records whose handle or subject is absent or not text. Each must end in a refusal with nothing published. An identity that the index does not list, and one that the same account already holds, can still be linked. As a control, the added cases were run against `574b3a3e…`, and it failed all 28.

```sh
node --max-old-space-size=2600 tests/testnet-image-review.mjs <0305ecf7 image>
```

| Edit | Bundle SHA-256 | Functions |
| --- | --- | --- |
| None | `0305ecf7…` | 831 |
| Publisher page title | `3d4b5d21…` | 831 |
| Remove an optional file | `19e07ce8…` | 831 |
| Add a page | `a52a0998…` | 831 |
| Two lineage records | `3c28242c…` | 833 |
| Records, title and page together | `6cd3803b…` | 833 |
| Two compiler generations | `ce58fad1…`, `1a70f63e…` | 832, 833 |
| Handoff | `a7391fda…` | 831 |

The independent assembler and the image's own compiler produced the same bytes each time. #35 has no local package for this image that the test can use yet, so its packaged worker was not run.

### Review at another origin

An isolated installation serves its own address, so its bytes differ from every pinned image. The reviewer can now check one without a new pin. It needs a reviewed Studio base (`574b3a3e…` or `0305ecf7…`) and a small public [origin model](https://github.com/afflom/prism-console/pull/35), whose SHA-256 the operator supplies separately. **These were local tests with made-up receipts. No installation was contacted.**

[The verifier](../../build/dispatch-model/verifier/modeled-origin.mjs) does not use #35's transform. It:

1. checks the model, which may name only the address, the peer audience, the console's OAuth client and an optional sign-in issuer. Stable, `workers.dev`, plain HTTP, ports and unknown fields are refused.
2. checks every rule of the base against its existing pin, then applies the model to eight rules, the OAuth documents and two translator policies. Each place is counted, so a missing or additional address is refused.
3. applies the later changes that the operator names in the pins file, described below.
4. assembles the kernel and distribution, which must equal the installed bytes.
5. runs the behavior checks at the new address. A request or token for the stable address must be refused there.

Release edits are replayed on the same base. An edit may not touch the eight rules, the issuer or peer policy, the OAuth documents, or name either address.

[The installation check](../../build/dispatch-model/verifier/origin-installation.mjs) takes the image, request and receipt together, with four trusted digests: model, image, request and receipt. The pins file holds `modelSha256`, `imageSha256`, `requestSha256` and `receiptSha256`, and `changes` for the later builds. It recomputes the whole request and expects canonical bytes for both documents. A file that agrees only with the installation is not enough.

```sh
node --max-old-space-size=2600 verifier/origin-installation.mjs <image> <base> <model> <request> <receipt> <pins.json>
```

The reviewer process accepts the same files after the revision reference, as `--origin <base> <model> <request> <receipt> <pins.json>`. The operator file accepts them as `installation`.

| Base | Origin | Image | Reproduced |
| --- | --- | --- | --- |
| `574b3a3e…` | `https://review.test` | `6dec2709…` | Yes. The request is #35's `4c17b0b1…` |
| `0305ecf7…` | `https://review.test` | `31f2e087…` | Yes. The request is #35's `1b4000fb…` |
| `574b3a3e…` | New, with issuer keys at the shared path | `e6366530…` | Yes |
| `0305ecf7…` | New, with issuer keys at their own path | `5864c863…` | Yes |

The first two are regression examples, and the review itself does not know their digests. The last two were made for this test with #35's `isolated-oauth.mjs --model` and `--model-ownership`, from fresh models and disposable issuer keys. This record keeps only their digests. #35's own tool computed the same request digest for both.

```sh
node --max-old-space-size=2600 tests/modeled-origin-review.mjs <base> <model> <image>
```

The assembler also matched the images' own compilers for releases with a new title, a removed file, and the records, title and page together. The test refuses 129 altered files, pins, models and edits, or 149 for a model with an issuer. An image changed together with its request, receipt and pins still fails the byte comparison.

The reviewer process also ran against #35's local package of `6dec2709…`, with manifest `69fb0b5b…`, in a trial merge of both branches. It rebuilt a private revision with three edits as `98ca83a8…`. All 124 responses named the package's ledger, and the reviewer wrote nothing. Release admission still fails.

```sh
node --expose-gc --max-old-space-size=2600 tests/reviewer-connection.mjs --testnet --slot <package> --origin <base> <model>
```

#### Later builds

[#35](https://github.com/afflom/prism-console/pull/35) then corrected two problems and offered a second layout for the sign-in documents. An operator states which of these to expect in `changes` in the pins file, sorted by name. A file without `changes` expects none, so it refuses these builds.

[#30](https://github.com/afflom/prism-console/pull/30) calls the verifier from its own code and states no changes. There the pinned image selects one of the two complete layouts that #35 builds, through its replay rule. No rule or script is read from the image, and the result must still equal its bytes. With #30, it also reproduced the four-edit release `fd443ed6…` on a new issuer.

| Change | What must differ |
| --- | --- |
| `kept-audience` | The controller keeps an unsaved profile visibility choice when a late account reply arrives. Four exact replacements in one part |
| `modeled-replay` | `protocol.replay` compares with the modeled address, in exactly two places |
| `separate-issuer` | The general OAuth document keeps the base's token endpoint, and only the installation's own issuer document names the modeled one. The model needs its own key path |

| Base | Origin | Image | `changes` | Request |
| --- | --- | --- | --- | --- |
| `0305ecf7…` | `https://bridge.test` | `a33a0f8c…` | `kept-audience`, `modeled-replay` | `0b713bcc…` |
| `0305ecf7…` | `https://bridge.test` | `dd10b701…` | All three | `48ee8674…` |

Both were rebuilt byte for byte, with 831 functions. Stating one change too few or too many is refused, so an image with the other layout does not pass. The visibility check runs the served controller code with stand-in controls: a choice survives a late reply and another update, but not a save, a sign-out or another key.

```sh
node --max-old-space-size=2600 tests/modeled-origin-review.mjs <base> <model> <image> --changes kept-audience,modeled-replay
```

**Known limits:**

- In the four older images, the capability replay (`protocol.replay`) compares the resource and issuer with the stable address. Its `resource.origin` and `issuer.binding` checks fail there for a correct installation. The verifier expects exactly this result, so it stays visible. `modeled-replay` corrects it.
- Other texts still name the stable address, such as the MCP instructions and the browser's endpoint. The base has them, the model does not change them, and byte equality confirms that.

### Read an installation for another driver

[#36](https://github.com/afflom/prism-console/pull/36) authors two generations on an installation and then needs an independent reader. [`tests/installed-reader.mjs`](../../build/dispatch-model/tests/installed-reader.mjs) is that reader. **It has only run against local stand-ins, with disposable accounts and made-up receipts.**

```js
const reader=installedReader(inputs);        // Refuses missing or mismatched inputs. Sends nothing.
const {reviewerKey}=await reader.check();    // Before the first write
// The driver authors both generations, then:
const {reviews,sessions}=await runIndependentReviews({...reader.driver(),firstReference,secondReference,testnet});
const engines=await reader.engines();
reader.close();
```

| Input | Value |
| --- | --- |
| `type` | `prism.installed-reader.v1` |
| `origin`, `identity` | Reviewed HTTPS origin and authenticated installation identity |
| `root` | SHA-256 of the trusted root |
| `directory`, `subject` | Publisher directory and the certified reviewer's name in it |
| `reviewer` | `key` (Ed25519 JWK), `draftKey` and optional `account`. With a `token` from a separate sign-in, `key` needs only its public `x` |
| `assembler` | Reference of the saved assembler |
| `image`, `lineage` | Only when the installed image descends from another root |
| `installation` | Only for [another origin](#review-at-another-origin): full paths of `base`, `model`, `request`, `receipt` and `pins`. The image is then its own trusted root and needs no lineage |

- `check()` asks for the installation's ledger without credentials, signs in, and opens the assembler. `reviewerKey` is the digest of the key that the installation reports for that session. It must equal the certified key, also when a token is used.
- `driver()` returns the reader, connection and references under the names that #36 uses. Each review is a new process and connection, and any write is refused.
- `engines()` repeats both generations on the native and the portable engine, in processes without a network. The first generation must build the second, and both must equal the reviewed bytes. The rows have #36's shape: parent refusals, digests and the eight chunk widths of each generation.

The file does not replace the global `fetch` and does not depend on the working directory. `tests/independent-review-session.mjs` does replace it, because it loads the fixtures, so a live driver must not import that file.

The test serves an installation over HTTPS on the loopback interface. A separate process reads it with the real network function:

```sh
node tests/installed-reader-review.mjs
```

In a trial merge with #35 and #36, `--slot` and `--issuer` ran the same test on #35's packaged worker, with #36's own `runIndependentReviews`:

| Installation | First generation | Second generation | Requests |
| --- | --- | --- | --- |
| Local parent, `41a1919f…` | `0988752e…` | `5b9ad538…` | 390 |
| #35 package of `a33a0f8c…` | `9a69cfb8…` | `2b0abd64…` | 394 |
| #35 package of `dd10b701…`, with new issuer keys | `dd434c8e…` | `396051f7…` | 394 |

The reader wrote nothing. Both engines gave the same rows, with default widths 46000, 32768 and 24576. Before any review, 20 wrong inputs were refused, or 21 for a package. A reviewer who signs in with a token, and an installation that needs a lineage, were not tested here. At `e73a6855`, #36's operator command opens this reviewer without the origin files, so it cannot review one of #35's images until it uses this reader.

### Check a saved signature

A signed review can be checked later without running it again. A new run would be another record, which the signature does not cover.

```sh
node verifier/saved-review.mjs <record.json> <envelope.json> <directory.json> <reviewer> <identity.json> <receipt.json>
```

It accepts this review and #36's hosted record. The certified key must have signed the exact record, the generation digests and the installation. The directory, reviewer, identity and receipt come from the operator. It proves who signed which bytes. The checks of the record's findings stay in the reviewer of each record type.

### Review with the operator's accounts

The reviewer stages can take their accounts and private references from an operator file. **They have only run against a local stand-in with disposable accounts.**

The [file](../../build/dispatch-model/tests/independent-review-operator.mjs) must be outside the checkout, in a directory that only the operator can read. All fields except `installation` are required, and unknown ones are refused:

| Field | Value |
| --- | --- |
| `type` | `prism.review.operator.v1` |
| `origin`, `identity` | Reviewed HTTPS origin and authenticated installation identity |
| `directory`, `subject` | Publisher directory and the certified reviewer's name in it |
| `root`, `release` | SHA-256 of the trusted root and of the reviewed first generation |
| `accounts.owner`, `accounts.reviewer` | `key` (Ed25519 JWK), `draftKey` and `account` (optional for the reviewer). With a `token` from a separate sign-in, `key` needs only its public `x` |
| `references` | `first` and `second` revisions, and `assembler` |
| `testnet` | `name`, reviewed `head` and `instance` of the running Testnet |
| `installation` | Only for [another origin](#review-at-another-origin): full paths of `base`, `model`, `request`, `receipt` and `pins`. They must name the same root, origin and ledger |

The owner, the reader and the signer must use three separate keys. The file never holds the signing key. `evidence` stops after preparing the signing request, and `save` continues with the envelope that the reviewer signed elsewhere. Full references and results stay beside the operator file.

With the root installed, and the reports for the release in `build/workspace-probes/<release>`:

```sh
node --expose-gc --max-old-space-size=2400 tests/independent-review.mjs lineage --operator <file>
```

```sh
node --expose-gc --max-old-space-size=2400 tests/independent-review.mjs evidence --operator <file>
```

```sh
node --expose-gc --max-old-space-size=2400 tests/independent-review.mjs save --operator <file> <envelope.json>
```

```sh
node --expose-gc --max-old-space-size=2400 tests/independent-review.mjs reopen --operator <file>
```

Then, with the release installed on the same ledger:

```sh
node --expose-gc --max-old-space-size=2400 tests/independent-review.mjs successor --operator <file>
```

The [test](../../build/dispatch-model/tests/operator-review.mjs) refuses 18 altered operator files, origin files for another installation, files that others can read, files inside the checkout and the stable origin. Its stand-in then ran all five stages from the operator file. Both generations, the signed evidence and the Testnet result matched the fixture stages.

The author and refusal stages never use the operator file. Keep destructive setup on a fixture or a disposable installation. The installed review uses the separate transition procedure below.

### Verify a publisher record

For the hosted run, add the recorded sessions to the record as `publisher.sessions`. Then prepare the statement, have the reviewer sign it, add the envelope to the record as `publisher.envelope`, and verify it:

```sh
node verifier/independent-review.mjs prepare <record> <trusted-identity> <trusted-receipt> <trusted-directory> <reviewer-subject> <trusted-revision-review>
```

```sh
node verifier/independent-review.mjs verify <record> <trusted-identity> <trusted-receipt> <trusted-directory> <reviewer-subject> <trusted-revision-review>
```

**A passing check is not release admission.** The result always says `releaseReady: false`.

**Receipt format:** #35 has agreed to use the receipt type and `bundleSha256` field below. No publisher has issued one yet. The check expects JSON with `type` (`prism.publisher.installation.v1`), `publisher`, `bundleSha256`, `entryPointSha256` and `ledgerSha256`, and allows more fields. The operator must confirm that the receipt is authentic. The check only compares its digest.

## Inputs for another installed review

- a publisher installation with private revisions, artifacts and named Testnets, from #35 and #17
- a reviewer certificate issued by the publisher, with its key held by the reviewer
- a fresh standards run for the release installed there, made with the pinned tools
- an authenticated installation receipt in the agreed format
- the operator's accounts and private references, supplied in [the operator file](#review-with-the-operators-accounts)
- the transition collector and an isolated ledger for the refusal cases

### Rechecking the installation across a transition

Run `node tests/review-transition.mjs STAGE CONFIG [FILES...]` from
build/dispatch-model. Use the private operator configuration described above.
Keep the original installation identity in CONFIG throughout. If the
successor does not yet exist, omit both references.second and testnet in
the first four stages. Supply both from successor onward. Run lineage,
evidence, save (with the returned reviewer envelope), then reopen at the
original installation. For successor, supply the verified child identity
JSON and its receipt bytes as the first two files. Use a fresh operator
configuration with the same root, accounts and stage directory when the
second revision and named Testnet become available.

The child must serve the translator identified in the first review, retain
the ledger and identify the expected installation on every response.
Check the installation receipt independently before supplying it.
Use exerciseRefusals from tests/independent-review-refusals.mjs for the
four groups with the isolated ledger's entry count as the writes callback.
Keep the results in a private JSON array in build, distribution, assembler
and evidence order. Collect with the same two child files followed by the
independently reopened review JSON and refusal array. Verify takes those
four files plus the detached envelope for the publisher request. Keep
the entire stage directory private, including both signing requests.

### Isolated origin observations

The on-demand installation needs its reviewed public origin model during
both reconstruction and standards observation. From build/dispatch-model,
use the pinned toolchain above and a directory that only the operator can
read. The five origin arguments are the same files as the reviewer uses.

```sh
node tests/factor-probes.mjs --workspace "$ROOT" "$CHILD" \
  --origin "$BASE" "$MODEL" "$REQUEST" "$RECEIPT" "$PINS" \
  --edits "$EDITS" issuer navigation passkey-observation stage-observation \
  capability-replay factor-observe
node tests/issuer-origin.mjs "$CHILD" \
  "build/workspace-probes/$CHILD_SHA256/issuer-report.json" "$ORIGIN"
```

The worker uses a local ledger and disposable credentials. Its OAuth
discovery responses, resource indicators, client registration, token issuer
and issuer key path must match the independently verified model. The
runtime-capabilities artifact and the staged emission receipt retain the
stable publisher endpoint. Neither field proves activation at that address.
The isolated issuer fixture serves the two disposable public keys on the
separate key path used by the publisher package. The client key set remains
on the default path.

The focused passkey observer checks the existing relying party, reload and
ten rejected assertions. The stage observer signs up to the first 38,000 source
bytes and captures the submitted envelope. These observations cover the
inputs consumed by the standards verifier. Run the full onboarding and
transactions journeys separately. The archive contains verifier inputs
and test code. Keep the reports and the installation files private.

On every reopen the verifier also checks both signed consent receipts
and the passkey assertions independently of the report digests. Run
`node tests/reopen-credentials.mjs "$CHILD" "build/workspace-probes/$CHILD_SHA256" "$ORIGIN"`
to exercise the refusals and check the staged signature. The source
partition ends at the last complete UTF-8 code point within 38,000 bytes.
