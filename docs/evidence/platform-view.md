# Proposal and Studio views from the UI model

The separate `--platform-view` build starts at `5f55d2ca`. Its
[UI model](../../build/dispatch-model/models/platform-view.json) supplies
the requests, proposal and patchset cards, signing action and guards,
operation selector, field rows and action bindings. The controller uses
the existing rule, text and view interpreters. It retains the exact
typed value parser and path traversal from the parent.

Both engines rebuilt
`3780ce3fddf01949da52b0421f7dfea365b0260e894184184cd4a9aea7c4550f`.
The bundle is 8,354,217 bytes with 34,390 available before evidence.
The compiled Wasm and worker are unchanged. The installer can be applied
independently of the new identity work.

## Observations

- Chromium compared 256 cards across four statuses, different parents,
  admission results, blockers, approvals and artifacts. All labels, DOM,
  action attributes, disabled states and selected proposal references agreed.
  The test resolves a stale queue reply last and verifies only one refresh.
- The same session matched all eight Studio field and operation bindings,
  option labels, required fields, initial template and empty schema error.
  Attribute order on tab buttons differs. The comparison checks DOM
  names, values, text and children without assuming attribute order.
- The separate Chromium Studio journey used a disposable signer and
  simulated ledger. Invalid type changes failed. An edit after preparation
  submitted nothing. The final signed statement contained the displayed
  operation list and the page had zero errors.
- The verifier rejected three changed model projections and four paired
  library and script changes. Both engines passed 86 staging checks each.

The platform group awaits independent review. The controller still
coordinates request order, extracts proposal facts, selects the initial
template and dispatches to the typed editor. No signing or workflow
approval follows from the comparison.

## Reproduce from build/dispatch-model

```sh
node --max-old-space-size=2096 bootstrap/measured-operands.mjs --platform-view
node tests/platform-view.mjs
node tests/studio-types-browser.mjs --successor=build/platform-view.json \
  --image-pin=3780ce3fddf01949da52b0421f7dfea365b0260e894184184cd4a9aea7c4550f
node --expose-gc --max-old-space-size=1910 tests/stage.mjs --bundle build/platform-view.json
```
