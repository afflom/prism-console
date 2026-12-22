# Runtime admission remains blocked

The [contributor run](runtime-admission.json) and [publisher evaluation](runtime-publisher.json) both reject the [exact declaration](runtime-declaration.json). The publisher evaluated the candidate's two rule expressions through its stable 1.51.0 MCP endpoint. This is a live rule evaluation. It does not install the development kernel or attest to its execution on the publisher.

| Check | Native | Portable | Publisher |
|---|---|---|---|
| Rank 30, current declaration | Refused | Refused | Refused |
| Rank 30, host toolchain required | Refused | Refused | Refused |
| Rank 32, current declaration | Refused | Refused | Refused |
| Rank 32, graphical authoring disabled | Refused | Refused | Refused |
| `runtime.accepted` vector for the candidate | False | False | Candidate unavailable |

Both negative inputs isolate one fault with the other runtime assertions set to true. They are ephemeral test objects. The exact declaration retains both false flags.

## Evidence needed for closure

The child matches the reviewed host interface and has 830 generated Wasm functions with zero inherited Wasm bodies. The callback review still identifies 610 application callbacks across 24 responsibilities alongside 147 generic callbacks. All 158 declared authoring forms have menu options. Removing the record form fails verification. Menu coverage alone cannot prove that every required generation operation runs in Prism. The browser interaction fixture in #2 has different bytes from this child. Its results cannot be attributed to the combined distribution.

## Reproduce

Run the contributor build from the root, install the locked compiler dependencies and run the verifier.

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
node tests/runtime-admission.mjs
node tests/runtime-admission.mjs --require-acceptance
```

The first run compares the observation to the saved live responses. The final command must fail on this candidate. When the input bytes or rule revision change, repeat `prism_compile` with action `eval_rule`, the candidate rank's `ruleExpr` and the exact parsed runtime declaration in `context`. Preserve the publisher version and revision and repeat the counterexamples before replacing the reviewed observations.

## Integrated runtime after #4

[Integrated report](runtime-integrated.json) and [generation results](runtime-generation.json) cover 5d28454653f4c8d950093bcdeac62025e92fd8a9070776baa4c0440309dcef4b. This combines #2, #4, #19 and #29. The bootstrap compacts edge driver fragments and rejects a changed syntax tree before or after substitution of the generated sections. The compiled distribution occupies 8,358,284 bytes and permits 30,737 escaped bytes for both evidence bodies.

The [callback comparison](runtime-delta.json) accounts for all 40 groups. Across the 757 original and 802 integrated library and mixed callbacks, 725 syntax trees matched by name, origin and enclosing group, including all 147 generic callbacks. Repeated anonymous functions are counted once per occurrence. Ten application groups changed. The count of callbacks within the 24 application groups is now 655. Group membership establishes a review obligation. It does not imply each nested operation needs a separate model.

Both engines reproduced all 42 outputs byte for byte using the installed compiler. All nine built-in models compiled to matching validated guest bytes. The isolated signing comparison signed one matching proposal per engine with no ledger writes. Native and portable staging passed 86 checks each. The runtime declaration remains byte-identical and the existing live publisher rule observation still applies to those declaration bytes.

Run in build/dispatch-model after the contributor build.

```sh
node bootstrap/release-models.mjs --runtime-integration
node tests/runtime-delta.mjs
node tests/runtime-admission.mjs build/runtime-integration.json
node tests/integrated-runtime.mjs
node tests/release-models.mjs --runtime-integration
node --expose-gc tests/stage.mjs --bundle build/runtime-integration.json
```

The first integration exposed two unbound pagination buttons in the signed-in #27 diagnostic. The subsequent integration binds the page controls to the queue operation and J-10 in the SCM panel. All digests and counts above refer to this revised integration or the explicitly named original contributor child.

## Two generations and restricted rebuilds

The [lineage](runtime-lineage.json) uses #36's pinned compiler change. The integrated parent uses a 46,000-byte chunk policy. The first child changes it to 32,768. The second child requires the first change and emits 24,576. Both engines produced identical child and grandchild bytes and rejected all three invalid parent paths. This local replay does not recover the lineage from a hosted Testnet.

Reproduce from build/dispatch-model after generating the integration. The wrapper verifies the test source hash and installs disposable inputs under build.

```sh
git fetch origin pull/36/head
git show 8784ea801e94bf84149095b3eafada35af5f5181:build/dispatch-model/tests/self-generation-engines.mjs > build/generation-check.mjs
node tests/runtime-lineage.mjs build/generation-check.mjs
node tests/runtime-isolation.mjs
```

In the [restricted runs](runtime-isolation.json), the outer test passed only the pinned image over standard input and the small runtime harness as code. Each inner process had an empty environment and Node's permission model denied filesystem access, child processes, workers, native addons and WASI. Both engines refused three planted reads and a subprocess launch, then recreated all 8,358,284 bytes in memory. The harness replaces fetch with a throwing function. This measures the installed rebuild path. It does not remove the bootstrap's layout assumptions or establish that all application decisions are editable.

## Graphical compiler changes

On the same integration, Chromium previewed, saved and restored each of five cumulative edits. The sequence defined an arithmetic operator, selected its case, added a preview interface, derived a cost and required a minimum cost. Each fresh browser session restored the operations and reproduced the exact preview bytes. The [five hashes](runtime-compiler-browser.json) are for the successive edited images. This exercises those five paths with a local ledger. The separate 158-form check is static.

```sh
CHROMIUM=/usr/bin/chromium node --max-old-space-size=2100 tests/compiler-service-browser.mjs --runtime-integration --route
```

## Form submissions

[Chromium's request inventory](runtime-bindings.json) complements the static menu check. Two runs produced the same digest. For each of the 158 declared authoring forms the test selected the control, checked its preset or entered probe text, chose a record field where required, clicked Preview and matched the complete submitForm edit. It reused the unmodified graph response for the pinned image and intercepted the edit request before compilation. Probe inputs test transport and need not make a valid program. The five changes above went through actual compilation.

```sh
CHROMIUM=/usr/bin/chromium node --max-old-space-size=2100 tests/compiler-service-browser.mjs --runtime-integration --bindings
cmp build/runtime-bindings.json ../../docs/evidence/runtime-bindings.json
node tests/runtime-admission.mjs build/runtime-integration.json --require-acceptance
```

The admission check derives both completeness flags from the reviewed boundary, generation and request records. It refuses a missing control and a portable run with child-process access. The final command exits 1 while 24 application groups remain unresolved. The declaration has the same bytes as the one refused by the publisher.
