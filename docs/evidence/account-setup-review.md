# `runCrossOsUserInteropCheck` boundary review

This reviews the 45 open callbacks of `runCrossOsUserInteropCheck` on the
common input `e78f20a3` (`/manager-app.js`, authored by `handoff-model` in
`e67d9fc` / `verifier/account-setup.mjs`). No image changes.

| | Callbacks |
| --- | ---: |
| Shared adapters, cleared | 15 |
| Still decide something that no model holds | 30 |
| Open target callbacks on `e78f20a3` (after `a66672c`) | 449 → **434** |
| Generic callbacks on `e78f20a3` (after `a66672c`) | 529 → **544** |

Every cleared callback is bound to its exact SHA-256 digest and enclosing
top-level owner function in
[account-setup-review.mjs](../../build/dispatch-model/verifier/account-setup-review.mjs)
and enforced by `verifier/host-sites.mjs` and `tests/composed-review.mjs`.
Pre-issuer images (including `352aa7f3`) do not receive these clearances.

## Shared adapters cleared (15)

| Adapter | Owner | Category | What it does |
| --- | --- | --- | --- |
| `setupIs` | `setupIs` | `generic-interpreter` | evaluates `setup.rules[key]` via `journeyIs` |
| `setupText` | `setupText` | `generic-display` | renders `setup.texts[key]` via `journeyText` |
| `setupStep` | `setupStep` | `generic-interpreter` | asserts non-empty `setup.steps[key]` rule list via `requireMatch`/`journeyIs`/`journeyText` |
| `setupOwner` | `setupOwner` | `generic-host` | reads `{subject, key, active}` snapshot from `state` and `privateIdentity()` |
| `setupEnvelope` | `setupEnvelope` | `generic-encoding` | wraps DSSE envelope fields `{payloadType, payloadBase64, signatureBase64, publicKeyRaw}` |
| `setupProviders` | `setupProviders` | `generic-display` | maps link records through `setupText('provider', {link})` |
| `(anonymous)` | `setupProviders` | `generic-display` | per-link projection `a => setupText('provider', {link: a})` |
| `normalizeHandleLocal` | `normalizeHandleLocal` | `generic-encoding` | lowercases, strips `setup.handle.prefixes`, splits on `setup.handle.end` |
| `isValidHandleLocal` | `isValidHandleLocal` | `generic-interpreter` | checks normalized handle against `handlePolicy` bounds, alphabet, pair, reserved, messages |
| `progressMatches` | `progressMatches` | `generic-interpreter` | compares progress receipt counts and skip order against supplied DOM tab datasets |
| `copyTextWithFeedback` | `copyTextWithFeedback` | `generic-host` | writes text to clipboard guarded by `setupStep('clipboard', ...)`, reports via `setup.topics.copied` / `setup.texts` |
| `decodeJwtPayloadUnsafe` | `decodeJwtPayloadUnsafe` | `generic-encoding` | base64url-decodes and JSON-parses segment 1 of a 3-part JWT (returns `null` on malformed input) |
| `(anonymous)` | `runCrossOsUserInteropCheck` | `generic-crypto` | byte-to-two-digit lowercase hex formatter |
| `c` | `identityReceipt` | `generic-encoding` | checks canonical base64url string of exact decoded byte length |
| `(anonymous)` | `identityReceipt` | `generic-host` | zips statement field names with payload array items `(g, i) => [g, a[i]]` |

## Hard-coded decisions left open (30)

| Owner | Count | Decides in code | Missing in the model |
| --- | ---: | --- | --- |
| `runCrossOsUserInteropCheck` | 6 | parallel GraphQL query order, `.catch` fallbacks, nonce/SHA-256 verification flow, result shape | cross-OS interop flow spec |
| `identityReceipt` | 2 | envelope/statement verification sequence and field ordering | receipt verification flow |
| `renderAccountProgress` | 2 | DOM tab selector `[role="tab"][data-progress-field]`, version bump, pill/checklist rendering | progress DOM view model |
| `accountProgressReceipt` | 1 | `accountReadVersion++` and `onboardingProgress` state update gating | progress receipt state rule |
| `checkHandleLive` | 1 | local validation → availability query → `setupStep` error branch order | handle check workflow |
| `hydrateUserAccountFromRekor` | 6 | auth guard, stale-read drop (`g`), profile merge fallback rules, list normalization, route refresh map | hydration workflow spec |
| `enrollNewUserAccount` | 1 | handle check → Ed25519 custody reuse/keygen → enroll/sign/register → vault/localStorage persistence | enrollment workflow spec |
| `getOidcLinkNonce` | 1 | `setupStep('signedIn')` gate and SHA-256 nonce hash derivation | OIDC link nonce spec |
| `commitAccountUpdate` | 3 | repeated `active` session guards, prepare/sign/update sequence, post-commit UI refresh order | account update workflow |
| `linkOidcIdentity` | 6 | JWT vs contact branch, issuer/nonce verification, email `@`/`.` syntax check, duplicate filtering | OIDC link workflow |
| `toggleOnboardingSkip` | 1 | read-modify-append skip list and delegate to `commitAccountUpdate` | skip-toggle action spec |

## Reproduce

From `build/dispatch-model` with `build/issuer-transport.json` (`e78f20a3`)
and `build/combined-paths.json` (`352aa7f3`) extracted:

```sh
node tests/account-setup-review.mjs
node tests/edge-identity-review.mjs
node tests/worker-dispatch-review.mjs --refusals
node tests/interaction-dispatch.mjs
node tests/combined-assembly.mjs --parent && node tests/combined-assembly.mjs --refusals
node ../../.github/acceptance.test.mjs
```
