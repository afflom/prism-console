# Installed browser intent contracts

From build/dispatch-model, run `CHROMIUM=/usr/bin/chromium node tests/installed-intents.mjs`
with both measured images present. The test checks the input digests, routes the page
to the local kernel, blocks service workers and external traffic, and appends a test
accessor to the browser module in memory. It reads the table populated by the page's
own installation code. This is instrumented replay, separate from the release journeys.

| Input | Listener keys, bindings and flows matched | Row controls matched | Removed declarations rejected | Fault cases attributed |
| --- | ---: | ---: | ---: | ---: |
| shared-browser 51a56416 | 163 | 33 | 95 | 315 |
| issuer-transport e78f20a3 | 163 | 33 | 95 | 315 |

The static check recomputes the model digests from the reviewed contracts. Removing
any one of 95 declarations across nine built-ins failed that comparison. Some
built-ins share an operation. There are 58 distinct declared operations and 24
declared row actions. Comparing the complete installed tables also covers the
12 listeners and nine row controls outside the declared intent checks.

For each image, the in-page check started and ended with zero faults. It detected
151 individual binding substitutions, 58 replaced flows, 58 absent operations,
24 replaced row controls and 24 absent row controls. Each case compared the exact
fault records against the owning prisms and journeys from the interface model.
J-20 saw every fault. An absent operation has no installed listener to identify a
local journey. Row faults also go to J-20 alone. An unrelated passing row stayed
unchanged.

This measures binding identity and fault attribution. It does not exercise the
effects of each operation, classify any callback or change publisher admission.
