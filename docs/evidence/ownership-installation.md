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
