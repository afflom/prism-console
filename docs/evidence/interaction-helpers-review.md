# `roleLabel` boundary review

This reviews the 54 open callbacks of `roleLabel` (`52` library + `2` mixed) on
the common input `e78f20a3` (`/manager-app.js`, authored by `handoff-model` in
`e67d9fc`). No image changes, and this does not touch or review the separate
`--interaction-dispatch` child `bc231cc7`.

| | Callbacks |
| --- | ---: |
| Pure `library` shared adapters cleared (`reviewedInteractionHelpers`) | 34 |
| Still decide policy, workflow, or dispatch (`18` library + `2` mixed) | 20 |
| Open target callbacks on `e78f20a3` (after `316b3f2`) | 386 → **352** |
| Generic callbacks on `e78f20a3` (after `316b3f2`) | 592 → **626** |

Every cleared callback is bound to its exact SHA-256 digest and enclosing
top-level owner function in
[interaction-helpers-review.mjs](../../build/dispatch-model/verifier/interaction-helpers-review.mjs)
and enforced by `verifier/host-sites.mjs` and `tests/composed-review.mjs`.
Pre-issuer images (including `352aa7f3`) do not receive these clearances.

## Shared adapters cleared (34)

| Adapter | Owner | Category | What it does |
| --- | --- | --- | --- |
| `flowStep` | `flowStep` | `generic-interpreter` | evaluates `flowRules.steps[name]` via `requireMatch`/`journeyIs` |
| `flowText` | `flowText` | `generic-display` | renders `flowRules.texts[name]` via `journeyText` |
| `bindRow` + `(anonymous)` | `bindRow` | `generic-interpreter` | binds `rowControls[d]` event listener with consent, exclusive lock, step loop, and failure routing |
| `updateStudioValue`, `(anonymous)` (×2), `j`, `o` | `updateStudioValue` | `generic-json` | updates JSON operation path with `blockedNames`, `sameRecord`, safe-integer checks, and `keeps` error suffix |
| `renderSettingsFavorites` + `(anonymous)` (×2) | `renderSettingsFavorites` | `generic-display` | filters `flowRules.favorites.hidden`, renders pinned/open buttons, binds `favoritePin` row controls |
| `own`, `lookup`, `subject`, `publicKey`, `signedIn` | `installInteractions` | `generic-host` | `Object.hasOwn` lookup and live custody/session snapshot readers |
| `sub`, `(anonymous)` (`([k,x])`), `described`, `get` | `installInteractions` | `generic-interpreter` | recursive value evaluation, schema vocabulary lookup, step field reader |
| `(anonymous)` (`lookup` wrapper, `row.op`), `press` | `installInteractions` | `generic-host` | lookup adapter, op matcher, trusted/lock/signedIn snapshot |
| `(anonymous)` (×3 DOM predicates) | `installInteractions` | `generic-display` | visibility, `contains(active)`, and focusable tabIndex predicates |
| `(anonymous)` (drawer/uri/field/revoke), `error` | `installInteractions` | `generic-host` | ID/URI matchers, field pair projector, `URL.revokeObjectURL`, `err.message` |
| `(anonymous)` (prefix matcher, `caches.delete`) | `installInteractions` | `generic-storage` | cache key prefix predicate and Cache API deletion call |

## Hard-coded decisions left open (20)

| Owner | Callback | Kind | Decides in code |
| --- | --- | --- | --- |
| `installInteractions` | `installInteractions` | `mixed` | installs service/source/template/dispatch bindings |
| `installInteractions` | `(anonymous)` (listener) | `mixed` | submit/handoff branching and event execution |
| `installInteractions` | `custody.open` | `library` | calls `ensureLocalCustodyKey()` to open custody |
| `installInteractions` | `graph.verify` | `library` | queries revision and runs verification step |
| `installInteractions` | `graph.evaluate` | `library` | dispatches `evaluateGraphDelta` query |
| `installInteractions` | `accountProfile` | `library` | builds profile payload with fallback name rule |
| `installInteractions` | `value` | `library` | expression evaluation with depth limit |
| `installInteractions` | `template` | `library` | `OP_TEMPLATES` vs schema descriptor synthesis |
| `installInteractions` | `(anonymous)` (×2) | `library` | template field filtering and empty-field defaults |
| `installInteractions` | `execute` | `library` | flow step interpreter with depth limit |
| `installInteractions` | `(anonymous)` | `library` | prepare/review/signer callback payload |
| `runPrivateRow` | `runPrivateRow` | `library` | draft-key fetch, `mcpCall`, transition step |
| `revokeSelectedAssistant` | `revokeSelectedAssistant` + 4 nested | `library` | local vs delegated revocation workflows and statement checks |
| `IfStatement` / `ExpressionStatement` | `(anonymous)` (×2) | `library` | no-op listener callbacks (`()=>{}`) |

## Reproduce

From `build/dispatch-model` with `build/issuer-transport.json` (`e78f20a3`)
and `build/combined-paths.json` (`352aa7f3`) extracted:

```sh
node tests/interaction-helpers-review.mjs
node tests/signing-helpers-review.mjs
node tests/account-control-review.mjs
node tests/account-setup-review.mjs
node tests/edge-identity-review.mjs
node tests/worker-dispatch-review.mjs --refusals
node tests/interaction-dispatch.mjs
node tests/combined-assembly.mjs --parent && node tests/combined-assembly.mjs --refusals
node ../../.github/acceptance.test.mjs
```
