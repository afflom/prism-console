# Release selection, Studio and browser measurements together

The selection build keeps the historical build paths and operator pins intact.
Run from build/dispatch-model, with JOURNEYS pointing to the absolute
build/dispatch-model directory at #27 commit 7c992c8. Start with the same
account-observation.json (b4a459dd) and lexical.json and measurement-combined.json
as in [runtime admission](runtime-admission.md).

```sh
node --max-old-space-size=3100 bootstrap/studio-review.mjs "$JOURNEYS/build/account-observation.json" --selection
node --max-old-space-size=2500 bootstrap/compact-scopes.mjs --lexical --selection
HERE=$PWD
(cd "$JOURNEYS" && node bootstrap/browser-measurements.mjs "$HERE/build/release-selection-combined.json" --selection)
node bootstrap/measurement-fit.mjs "$JOURNEYS/build/selection-measurements.json" --selection --preserve-helpers
F=$HERE/build/selection-measurement-combined-short.json
node bootstrap/nested-locals.mjs --bundle build/selection-measurement-combined.json --out "$F"
node tests/nested-locals.mjs selection-measurement-combined
node tests/studio-site-comparison.mjs --selection-scopes
cmp build/selection-site-comparison.json ../../docs/evidence/selection-site-comparison.json
node --expose-gc tests/stage.mjs --bundle "$F"
export CHROMIUM=/usr/bin/chromium
node tests/draft-signing-browser.mjs --selection
(cd "$JOURNEYS" && node tests/measurement-browser.mjs "$F" build/measurement-selection-browser.json && node tests/measurement-review.mjs "$F" measurement-selection-browser build/measurement-selection-report.json)
```

Build order and SHA-256 prefixes

| Step | Image |
|---|---|
| Studio with release selection | 6d2341ec |
| Short lexical bindings | 9add5e89 |
| 21 measurement sources | 2045fbd4 |
| Preserve the graph helpers | 8a546667 |
| Editable Studio operation | 7d06cfb9 |
| Nested locals | fe8d04ec |

The editor exceeded the projection budget when both changes were applied.
Two presence tests in the same disjunction read literal maps using the same
operation key. The transform checks both shapes and combines their keys.
The expression and depth limits are unchanged.

The final 8,325,724 bytes leave 63,297 bytes for both escaped evidence bodies.
Both engines passed 86 stage checks each. Chromium 156.0.8078.79 previewed
setReleaseRefresh at 120 seconds. All 26 measurement rows matched 4931d293,
including the anonymous J-14 failure. Six negative checks passed.

[Thirty callback comparisons](selection-site-comparison.json) include the
enclosing declarations from b0e2a65d. Both the original text and parsed
structure match. Edge callbacks match both inventories. No approval moves to
fe8d04ec. The four export choices and stream timer are still open.

## Independent rebuild and controls

Use the same generation-check.mjs as the 4931d293 review. The field capture
removes only setStudioOperation and setReleaseRefresh before comparing every
remaining request to that prior capture with the prior source identity.
Admission separately pins the full unmodified sequences.

```sh
git show 8784ea801e94bf84149095b3eafada35af5f5181:build/dispatch-model/tests/self-generation-engines.mjs > build/generation-check.mjs
node tests/compiler-service-browser.mjs --selection-scopes --direct
node tests/compiler-service-browser.mjs --selection-scopes --bindings
node tests/integrated-runtime.mjs --selection-scopes
node tests/runtime-isolation.mjs --selection-scopes
node tests/runtime-lineage.mjs build/generation-check.mjs --selection-scopes
node tests/isolated-generations.mjs --selection-scopes
for name in fields bindings generation isolation lineage isolated-generations
do
  cmp "build/selection-$name.json" "../../docs/evidence/selection-$name.json"
done
node tests/runtime-admission.mjs "$F" --selection-scopes
cmp build/runtime-admission.json ../../docs/evidence/selection-admission.json
node --expose-gc tests/release-selection.mjs --selection-scopes
node --expose-gc tests/release-selection.mjs --selection-scopes --portable
```

Chromium observed 29 of 29 direct edits and 158 of 158 form submissions.
Both engines regenerated all 42 outputs and the same nine guest targets.
Isolated runs reproduced the input and two successors, 2899cce8 and b39572a5.
The native selection comparison matched 4,000 ledgers, 16,000 visits and
95,916 requests against b0e2a65d. All 37 rule mutations changed a decision.

The [admission report](selection-admission.json) still has 22 application groups,
673 callbacks and 166 generic callbacks. Adding --require-acceptance refuses
the open inventory. This is a local result only.

The portable comparison matched 60 ledgers, 240 visits and 1,436 requests.
The [portable result](selection-measurement-combined-short-portable.json)
and [native result](selection-measurement-combined-short-native.json) record
the independent refusals. Both produced the same edited child.

The [publisher result](runtime-publisher.json) reproduced on four fresh
prism_compile eval_rule requests for the unchanged a6ba195a declaration
and 30432789 rule revision. For ranks 30 and 32, the actual declaration
and each isolated counterexample compiled and returned admissible false.
Both local engines returned the same four decisions and runtime.accepted false.
