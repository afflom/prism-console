# Ordered browser with drawer synchronization and offline recovery

The shared build starts from corrected ordered readback
`c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67`.
It applies the [drawer model](drawer-collection.md) and the isolated recovery
page correction in one rebuild. It does not use the old 9caff52f browser
as a build input. That comparison image retains the dynamic expression
that failed staging.

## Reproduction

Run from `build/dispatch-model` with CHROMIUM pointing to the test browser.
Keep the issuer transport, browsing order and latest order inputs described
in [browsing-order.md](browsing-order.md). The probe comparison also reads
browser-probes, combined-account-views and account-transport.

```sh
node --max-old-space-size=2850 bootstrap/measured-operands.mjs --ordered-readback
node --max-old-space-size=2850 bootstrap/measured-operands.mjs --recovery-page
node --max-old-space-size=2850 bootstrap/measured-operands.mjs --shared-browser
node --expose-gc --max-old-space-size=2350 tests/stage.mjs --bundle build/shared-browser.json
node tests/readback-predicate-review.mjs
node tests/journey-readback.mjs 12000 build/latest-order.json build/shared-browser.json
node tests/journey-routing.mjs --shared-browser
node tests/probe-sources-review.mjs --shared-browser
node tests/drawer-collection.mjs --shared-browser
node tests/drawer-collection-review.mjs --shared-browser
node --max-old-space-size=2700 tests/drawer-collection-review.mjs --shared-browser --compiler
node tests/recovery-browser.mjs --shared-browser
node tests/worker-dispatch-review.mjs 4000 --page --image=shared-browser
```

The six string predicates have an independent oracle frozen from 9caff52f.
Add `--control` to the predicate test when that image is available to
check the oracle against the original emitted interpreter and model.
The comparison includes non-string inputs, line endings, surrogate pairs,
length boundaries and individual character substitutions across the prefix
and body of valid identifiers.

## Verification on the combined image

Native and portable rebuilds matched SHA-256
`51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb`.
The distribution occupies 8,349,029 bytes. It has 39,578 bytes free before
evidence. The kernel SHA-256 is
`e7c27c75e1f4072b16b7e6d7c374a4f1ada317fc775014a0fba5ccd7c3b21c52`.

- Each engine accepted all 15 script chunks and passed 86 independent checks.
- Each corrected interpreter matched all 46,368 predicate comparisons.
  All six altered predicates produced differences. The tests also exercised
  an unrelated alphabet, prefix and length range in the emitted helpers.
- Across 89,079 paired sessions the reader refused earlier in the 886
  previously identified cases. No other differences appeared. The ten
  routes rejected 140 changed inventories before sampling. All 17 probe
  sources matched without network access.
- Chromium matched 3,000 seeded drawer sessions and refused all six stale
  updates. The review preserved the other browser declarations and 394
  approvals. Five drawer callbacks and 477 other callbacks remain open at
  this review. Four altered declarations and three rule changes were refused.
- The worker matched the recovery control byte for byte. Only the nested
  HTML escape helper retained its approval inside the renderer. Chromium
  verified a disposable entry and refused a changed chunk and an unauthorized
  key. The 4,000-case worker check reported no findings. Eleven invalid
  recovery inputs stopped before signing.

These measurements do not establish runtime completeness, publisher
acceptance, provider consent or a signed release.
