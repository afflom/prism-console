# Account ownership checks on the isolated Studio installation

The account reader in the Studio build uses a compacted local binding.
The #8 integration run took this name from the first binding of
`response.account` when checking the retrieved record list. The initial
projection and its rebuild both produced
`ec60d712515a39fc4c72f5b2eacc25b69cb4eee8ba3f66b352a691ef2f3c158c`.
After lexical compaction the input to this build was
`341c2a63c7ca847c9bff7b45439cd1f22f5fa7d89586e8397c0f2fd85dfc01c7`.
The older Studio build and operator pins are unchanged.

From `build/dispatch-model`, set `OWNERSHIP_INPUT` to that compacted file.
Use a fresh output path. The receipt test also reads the earlier
[review and peer images](publisher-bridge.md) as controls.

```sh
model=8829fb49d2aeab4b7460cd7739fa1db7dac3660ee42228f67af85dee5f07f10c
image=31f2e08775bd2c5b9ecf1fe37d7bee8404cdf4e71ed51e9e095979d781000744
request=1b4000fb2b6f1662949dab8685e6653132c798b36ba0c4e3fc788ab4b89a08e3
node bootstrap/testnet-ledger.mjs --studio-ownership "$OWNERSHIP_INPUT"
node bootstrap/isolated-oauth.mjs --model-ownership tests/review-origin.json "$model" build/ownership-slot.json
node bootstrap/package-slot.mjs build/ownership-slot --model tests/review-origin.json "$model" build/ownership-slot.json "$image" "$request"
node tests/modeled-installation.mjs --ownership
```

The ledger build produced 8,361,811 bytes with SHA-256
`0305ecf7e058ede36374239da387b76aaec7fafdb14e84d2d23d4a40509f1d7d`.
The isolated review origin produced 8,361,144 bytes. Its package manifest
SHA-256 was `199e0159d098d5d827c8eecd86922247830d4ae833a0a38f72b96e6d6da4349d`.

In the combined checkout, run #8's
`node tests/provider-ownership-failclosed.mjs --fixed IMAGE` on each of
the compacted input, ledger build and review image. On each engine all
three images refused eight index failures and twenty second-read failures
with zero writes. Each allowed an empty index and a verified owner's renewal.
The receipt tests held the origin and ledger constant and rejected the
previous and current receipts when exchanged in either direction.

All results use disposable accounts, fixture receipts and isolated storage.
The request is unsigned. A hosted installation still needs independent
confirmation from the publisher.

### Reopen the issuer and browser shell together

Use `build/publisher-studio-ownership.json` from the ledger step above.
Set `RELEASE` to the absolute #34 build/dispatch-model directory and
`CHROMIUM` to the Chromium executable. Run from #35's model directory.

```sh
node tests/issuer-slot.mjs "$RELEASE" --ownership-shell
```

The in-process fixture creates a fresh pair of issuer keys and a new
origin model. It builds one image with --model-ownership and one serving
package with --model-shell. Each open checks the same directory, storage,
ledger and package. The test compares five shell, media and model responses
byte for byte and runs #34's eight observations across MJ-19, MJ-20 and
MJ-48. With Chromium it also exercises consent and identity readback with
both algorithms. The package directory is temporary. Its locally computed
manifest digest is useful only for this fixture. A real installation uses
the [operator's independently confirmed pins](offline-shell.md#package-handoff).

This command does not include the profile visibility edit or replay the
complete browser inventory. Keep the earlier shell results separate.

### Independent namespace and OpenID key sets

The optional `openid.jwksPath` field on the origin model and request accepts
only `/oauth/identity/jwks.json`. Both OpenID discovery projections use that
path on the model origin. The issuer serves the two public keys from the
pinned installation request after verifying possession of their private keys.
The public namespace document stays at `/.well-known/jwks.json`. It has
four opaque Ed25519 keys and a quoted BLAKE3 ETag over the exact asset bytes.
The package generator checks its SHA-256 against
`90d2ab7a4dfaa3481a8096d641a82db489aa28d4de70a539c68c538ccd0e836f`.
Omitting the field retains the existing issuer behavior.

For all origin models the verifier rejects workers.dev subdomains.
The generated translator maps those subdomains to the stable publisher
for authority resolution, which defeats isolation. The local trials use
a disconnected resolver for bridge.test or review.test.

### Compare live assembly with the corrected Studio build

The [compacted input](https://github.com/afflom/prism-console/blob/e660ef88/docs/evidence/runtime-admission.md#reproducible-fail-closed-ownership-path-b4a459dd--ec60d712--341c2a63)
from #8 is now reproducible using `--lexical --ownership`. Set
`OWNERSHIP_INPUT` to its build/lexical-ownership.json. Rebuild the ledger
image above, then run these commands from #35's build/dispatch-model.

```sh
node tests/publisher-head.mjs --studio-ownership --live
node tests/publisher-head.mjs --studio-ownership --assembly
node tests/publisher-scm.mjs --studio-ownership --assembly
```

Only the first command contacts Prism. It checks the parent before and
after sending the public kernel metadata and ordered chunk references
to the MCP assembler. The second rechecks the captured response locally.
The third exercises the generated controller up to its signing boundary
for both the captured head and an independently prepared candidate head.

On 23 December 2026 UTC the [live assembly](0305ecf7/publisher-studio-ownership-assembly-report.json)
kept parent daafc388 and returned version 1.52.0 with the expected
1,684,283-byte kernel and 221 references. The [browser code comparison](0305ecf7/publisher-studio-ownership-scm-report.json)
matched the release subject and refused all eleven alterations on each input.
The installed 7.8.0 controller and the candidate 7.9.0 controller issue
different receipt versions, runtime identifiers and seals. Their signing
bytes differ. Always review the actual publisher output for the intended
release. This exercise did not sign or stage an artifact, install a worker,
submit a proposal or change stable.
