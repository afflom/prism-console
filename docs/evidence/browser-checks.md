# J-28 and the browser measurement reader

The original reader destructured only two operands of each conjunction.
The third term of `versions.clean` excluded the obsolete version
`1.34.0`, so a response containing that version passed. On `fa54bf64`
the served reader reproduces this false pass on both engines.

The [projection](../../build/dispatch-model/models/summary-measurement.json)
requires a successful call without JSON-RPC, MCP or GraphQL errors,
a nonempty array matching the public snapshot and no obsolete version
in either the wire text or the canonical summaries. The model selects
an existing port. The browser reads the same-origin snapshot without
credentials. The interpreter evaluates conjunctions of two or more
operands, rejects invalid operand counts and prevents two missing
measurements from satisfying an equality check.

The verifier compares the source and emitted measurement model and
checks all five functions from `browserSamples` through
`runInPrismTestnet` in the workspace editor builds. It pairs each
reader with its own model. The historical pair remains available for
comparison. No callbacks receive a new classification from these pins.

## Replay on the registration build

From `build/dispatch-model`, with the [registration build](account-control.md)
at `build/assistant-registration.json`, run

```sh
node --max-old-space-size=2016 bootstrap/measured-operands.mjs --browser-checks
node --max-old-space-size=2140 tests/browser-checks.mjs
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/browser-checks.json
```

The two engines reproduced
`e57a85288b203d10ac9c9925b7ec60c2684595d33040efce5846fafdefc47009`,
8,346,007 bytes with 42,600 free before evidence. Each passed 86 staging
checks. Both returned 12 summaries equal to the snapshot and refused
13 altered replies plus malformed JSON. The independent verifier caught
changes to each function in both library and console together, and a
change in both source and emitted measurements.

The [Chromium controls](https://github.com/afflom/prism-console/blob/4e9a5a8a45c142012e2b156733c258850b3d2cc4/docs/evidence/summary-controls.md)
on that image reproduced the same 26 public results as the parent.
Only the cross-system identity probe failed. Stale metadata and a
missing summary each caused a separate J-28 refusal. The full provider
journey remains open.

## Composition with the issuer profile

Use the combined registration image `d119b883` as the input.
The order of the installer steps was independently reversed in a
disposable reconstruction and gave the same input on both engines.

```sh
node --max-old-space-size=2016 bootstrap/measured-operands.mjs --issuer-browser-checks
node --max-old-space-size=2140 tests/browser-checks.mjs --issuer-browser-checks
node --max-old-space-size=2140 tests/composed-review.mjs --issuer-browser-checks
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/issuer-browser-checks.json
```

Both engines reproduced
`5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757`.
The image takes 8,348,881 bytes, leaving 39,726 before evidence.
Both passed the same summary controls and 86 staging checks each.
The source differs only in the measurement projection and library
reference. The library differs only inside `browserSamples`. Wasm and
worker code are unchanged.

The review rechecked 106 browser and 57 worker sites, including the
relocation controls. Every one of the 56 callbacks in the five
Testnet functions remains application code. The inventory still has
572 application callbacks in 17 groups on this image. The independent
dispatcher review in [edge-reviews](edge-reviews.md) covers the exact
`263051a0` parent, where 571 callbacks remain in 16 groups. Neither
count implies release acceptance.

On `5f55d2ca` the Chromium controls in #27 gave the same outcomes.
Substitute `build/issuer-browser-checks.json` for the file in the
control commands. The 25 passing probes and J-14 refusal were unchanged
on normal input. Only J-28 changed on each altered input.

The dispatcher's independent test also replayed on these bytes with
40,000 effects and observed all 62 changes to the policy. The review
assignment now covers these bytes as documented in [edge reviews](edge-reviews.md).

```sh
node tests/effect-dispatch-review.mjs 40000 build/issuer-browser-checks.json
```
