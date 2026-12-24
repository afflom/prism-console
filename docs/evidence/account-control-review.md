# `delegationResults` boundary review

This reviews the 51 open callbacks of `delegationResults` on the common input
`e78f20a3` (`/manager-app.js`). No image changes.

| | Callbacks |
| --- | ---: |
| Display and host adapters, cleared (`reviewedAccountDisplay`) | 21 |
| Delegated query transport adapter, cleared (`reviewedAccountTransport`) | 1 |
| Still decide account-action, credential, or delegation policy | 29 |
| Open target callbacks on `e78f20a3` (after `840ed7e`) | 434 → **412** |
| Generic callbacks on `e78f20a3` (after `840ed7e`) | 544 → **566** |

Every cleared callback is bound to its exact SHA-256 digest and enclosing
top-level owner function in
[account-control-review.mjs](../../build/dispatch-model/verifier/account-control-review.mjs)
and enforced by `verifier/host-sites.mjs` and `tests/composed-review.mjs`.
Pre-issuer images (including `352aa7f3`, `5a7c0e23`, `d9ba3c6f`) do not receive
these clearances, and `delegatedQuery` is additionally excluded on the
pre-transport issuer image `61f5683c`.

## Shared adapters cleared (22)

| Adapter | Owner | Category | What it does |
| --- | --- | --- | --- |
| `accountRole` | `accountRole` | `generic-display` | maps `ROLES[a]`, pass-through `a`, or `accounts.texts.member` |
| `accountLocked` | `accountLocked` | `generic-host` | returns true when custody private key is absent or `sessionLocked` is set |
| `linkedRows` | `linkedRows` | `generic-display` | wraps `state.userAccount.linkedIdentities` items as `{link}` |
| `(anonymous)` | `linkedRows` | `generic-display` | per-item wrapper `b => ({link: b})` |
| `delegatedQuery` | `delegatedQuery` | `generic-transport` | dispatches JSON-RPC query using `accounts.transport`, `accounts.requests`, `accounts.denials`, and `accounts.limits.timeoutMs` (post-transport issuer images only) |
| `setOnboardingStep` | `setOnboardingStep` | `generic-display` | clamps step against `config.onboarding.tabs`, updates ARIA/hidden attributes and `accounts.display.step` |
| `restoreAudience` | `restoreAudience` | `generic-display` | resets audience input unless dirty for the current active identity |
| `renderOnboardingWizard` | `renderOnboardingWizard` | `generic-display` | renders onboarding inputs from `accounts.fields.onboarding`, issuer pressed states, linked/agent lists, and step |
| `(anonymous)` | `renderOnboardingWizard` | `generic-display` | maps agent row to `{agent, role: accountRole(d.role)}` |
| `renderProfileFields` | `renderProfileFields` | `generic-display` | renders `accounts.fields.profile`, lists, previews, organizations, and avatar/initials sliced to `accounts.initialsLength` |
| `(anonymous)` (×2) | `renderProfileFields` | `generic-display` | renders list rows via `accountView(accounts.display.listRow, ...)` and organization rows |
| `handleAvatarFile` | `handleAvatarFile` | `generic-display` | loads image file and center-crops to `accounts.photoPixels` square via canvas |
| `onload` (×2) | `handleAvatarFile` | `generic-display` | `FileReader`/`Image` onload callbacks encoding `accounts.photo` and notifying `accounts.display.photoNotice` / `accounts.texts.photo` |
| `renderAccountView` | `renderAccountView` | `generic-display` | renders vault keys, actor/issuance claims, linked rows, empty fallback, and connected agents |
| `(anonymous)` (×6) | `renderAccountView` | `generic-display` | row mappers for vault keys, claims, provider lookup, linked rows, agent harness join (`accounts.display.details` / `separator`), and non-empty filter |

## Hard-coded decisions left open (29)

| Owner | Count | Decides in code | Missing in the model |
| --- | ---: | --- | --- |
| `readOwnAccount` | 1 | unlock guard, query call, and own-account verification order | own-account read flow |
| `markContact` | 2 | contact lookup and `delegationResults` map write | contact mark state rule |
| `markLinked` | 2 | contact prerequisite check, delete-then-set `linked` marker | linked mark state rule |
| `unlinkOidcIdentity` | 8 | DOM input read/clear, live-session proof check, commit/verify/delete sequence | OIDC unlink workflow |
| `testTemporaryAssistant` | 8 | Ed25519 keygen, alias prefixing, grant/read/isolation/revoke/confirm sequence | temporary assistant lifecycle |
| `observeDelegation` | 3 | readback plan gate, owner match, agent/unlink assertion rules | delegation observation spec |
| `registerAssistantToAccount` | 2 | alias/role defaults, replace-vs-keep roster check, commit and notification | assistant registration workflow |
| `generateAndRegisterAgent` | 1 | extractable Ed25519 keygen, registration call, JSON credential download | agent key export workflow |
| `(anonymous)` (`ExpressionStatement`) | 1 | event listener binding pending audience changes per active identity | audience listener wiring |
| `loadConnectedAgents` | 1 | locked guard, `gqlFull` request, claim extraction and `userAgentsList` refresh | connected-agent refresh flow |

## Reproduce

From `build/dispatch-model` with `build/issuer-transport.json` (`e78f20a3`)
and `build/combined-paths.json` (`352aa7f3`) extracted:

```sh
node tests/account-control-review.mjs
node tests/account-setup-review.mjs
node tests/edge-identity-review.mjs
node tests/worker-dispatch-review.mjs --refusals
node tests/interaction-dispatch.mjs
node tests/combined-assembly.mjs --parent && node tests/combined-assembly.mjs --refusals
node ../../.github/acceptance.test.mjs
```
