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
