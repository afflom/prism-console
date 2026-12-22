# Intent contracts for built-in actions

Scope: local fixture. The browser ran against the local kernel; requests to the Prism origin were intercepted. Signed actions used a disposable Ed25519 maintainer identity. No hosted account, release or publisher record was read or changed. The [run record](intent-contracts.json) holds the inventory, every observation and the Testnet rows quoted here.

## Reproduce

From the repository root with Node 22.21.0 or later and Chromium or Chrome installed:

```sh
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
CHROMIUM=/usr/bin/chromium node --expose-gc --max-old-space-size=1900 tests/intent-contracts.mjs --write
CHROMIUM=/usr/bin/chromium node tests/intent-effects.mjs --write
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/intent-contracts-candidate.json
```

`--static` stops before the browser. The run builds everything from the contributor seed (`41a1919f…b53d`) and writes only under the compiler's build directory, plus the run record with `--write`. The contributor seed, its pins and the first build are unchanged.

## What changed

- [`models/intent-contracts.json`](../../build/dispatch-model/models/intent-contracts.json) declares, for each action, its input, precondition, effect, expected state or output, failure behavior, graphical controls and machine controls. It also lists the browser observations.
- [`bootstrap/intent-contracts.mjs`](../../build/dispatch-model/bootstrap/intent-contracts.mjs) applies it to the bundle that the browser-models installer returns. It refuses to install unless the contracts match the interface model, seals one short digest per action under the built-in that owns it, and adds a Testnet comparison of those digests with the listeners and row controls the page installed.
- [`verifier/intent-contracts.mjs`](../../build/dispatch-model/verifier/intent-contracts.mjs) checks the declarations against an interface model without running browser code.
- [`tests/intent-contracts.mjs`](../../build/dispatch-model/tests/intent-contracts.mjs) builds the candidate, two faulty candidates and a settle-only candidate, drives the controls on the candidate and on the settle-only candidate, and runs Testnet on the first three.
- [`tests/fixtures.mjs`](../../build/dispatch-model/tests/fixtures.mjs) gains `resetLedger`. Each observation now starts on an empty simulated ledger, so one cannot depend on another's writes.

Candidate bundle: SHA-256 `4efa05b3a4686674f337ac604a75839cb7e6abfa15d824739a13d39751f4772b`, 8,384,407 bytes, identical in two runs. It passed 86 native and 86 portable staging checks.

## 1. Every action has a contract bound to its controls

The nine built-ins declare 62 actions and 24 row actions over 163 bindings; 95 digests are sealed. The verifier found no difference between the declarations and the interface model: bindings, effects, failure behavior, owners, journeys and machine controls all match. Each built-in has at least one action, including User (2), Compiler (6 and 2 row actions) and Testnet (4).

Removing a contract, dropping an action from its built-in, or deleting any one of the seven required fields was refused for `checkInterop`, `build` and `testnet`.

Stated limits:

- 27 actions change only local interface state and have no machine operation. Each says so with a declared reason in place of a machine control.
- The SCM application is installed, not built in. Its 5 actions and 9 row actions are listed as deferred and have no contract here.
- 5 bindings have no element record (`home-address-form`, `prism-profile-drawer`, `browser-url-form`, `@window`, `@document`); the contracts mark them unrecorded.
- `refreshHealth` names `admissionController`, which is neither an MCP tool nor in the GraphQL schema text. Reported as a gap, not fixed.
- 4 row actions have no journey in the rendering code (`drawerApp`, `audio`, `video`, `typedField`).

## 2. Actual operations compared with declared postconditions

Chromium 159.0.8154.112 drove 29 actions and 16 row actions on the candidate, 45 of the 86 contracts. For each, the reading did not hold before the operation, the page state read after it matched the observation's stated reading, and the same reading was refused against a deliberately wrong one. No page error occurred.

| Family | Actions observed | Input |
|---|---|---|
| navigation | `navigate`, `finishOnboarding`, `onboardingStep` | pointer, keyboard |
| surface | `openDrawer`, `closeDrawer`, `showProfile`, `closeProfile`, `panel`, `category`, `accountIssuer` | pointer, keyboard |
| preference | `theme`, `togglePreference`, `fontScale` | pointer, keyboard, select |
| clipboard | `copy` (clipboard text read back and compared) | pointer |
| read | `openResource` | pointer |
| build | `build` | pointer |
| custody | `signIn` | pointer |
| profile | `editProfile` | typing |
| signed | `generateAssistant` | pointer |
| verification | `testnet` | keyboard |

25 of the 45 were added after the merge of #24, and `editProfile` reads a different place. Each was a settlement-only contract in the first revision:

| Operation | Driven by | Read after the operation |
|---|---|---|
| `filterDrawer` | typing `explorer` in the drawer search | one card left in the core grid, Prism Explorer |
| `subscribe` | the UOR Foundation button | the stored subscriptions name `uor://uor.foundation`; 8 entries drawn |
| `browseHistory` | Back, after two resources | the address is the first resource again |
| `bookmark` | Bookmark on a resource | the stored places hold that resource |
| `chooseFile` | Upload photo | the file chooser of `prof-photo-input` opened |
| `setAvatar` | a file set on the photo input | the avatar image holds a `data:image/webp` source, is shown, and is stored in the profile |
| `editProfile` | typing a name | the home greeting shows the name. The earlier reading was the typed field itself, which a no-op also satisfies. |
| `extendProfile` | Add contact | the field is empty, the contact is listed and stored |
| `enroll` | Create account with a handle | `Signed in as uor://adalovelace`, `Step 2 of 4`, the handle stored |
| `shortcuts` | Control+K | the drawer is shown and its search field has focus |
| row `homeLink`, `source`, `entry`, `inspect`, `link` | a saved place, Inspect Stream, Open Reader, Inspect URI, a link in a resource | the browser route and the address of that resource |
| row `homeApp`, `dockApp`, `drawerApp` | Open on the home grid, the dock and a drawer card | the route of the app; the drawer is hidden |
| row `favoritePin` | a favorite in Settings | `★ Pinned` on the control, and the app in the dock |
| row `unsubscribe` | Remove on a stream | stored subscriptions are `[]`; the empty notice is drawn |
| row `install` | Install to Drawer | the app is in the drawer, and the browser shows it |
| row `audio` | a `play` event on the audio element | the media slot is shown with `Playing: ` and the title |
| row `operation`, `typedField` | operation `#2` in Studio; typing in its field | the second pill is selected; the operation list holds the typed value |
| row `profileRemove` | the contact pill | no contact listed, `"contacts":[]` stored |
| row `revoke` | Revoke on a connected assistant (maintainer identity) | no Revoke control left; `No connected assistants loaded` |

Machine control: `prism_compile` (the operation behind `build`) rebuilt the candidate with one model edit, and refused the same request against a stale source revision with `STALE_WORKSPACE`.

A first run matched 17 of the 20 and stopped. The three misses were errors in how the test drove the page, not differences from a contract: `finishOnboarding` pressed Enter on a button in a hidden panel, `signIn` used a button inside a closed section, and `build` waited ten seconds for a button that is enabled later. The observations now open the last onboarding panel first, use the account page's sign-in button and wait up to a minute. The machine-control call was also changed to carry one model edit. The Testnet results below were the same in both runs.

Machine control: `prism_compile` (the operation behind `build`) rebuilt the candidate with one model edit, and refused the same request against a stale source revision with `STALE_WORKSPACE`.

A first run matched 17 of the 20 and stopped. The three misses were errors in how the test drove the page, not differences from a contract: `finishOnboarding` pressed Enter on a button in a hidden panel, `signIn` used a button inside a closed section, and `build` waited ten seconds for a button that is enabled later. The observations now open the last onboarding panel first, use the account page's sign-in button and wait up to a minute. The machine-control call was also changed to carry one model edit. The Testnet results below were the same in both runs.

### Detecting an action that returns without doing its work

Twelve actions and 24 row actions previously required only that their handlers return. Each now names an expected state, output or receipt. The [additional browser checks](../../build/dispatch-model/tests/intent-effects.mjs) reject settlement alone for all 86 contracts, even if someone adds it back to the list of allowed names.

Chromium opened the emitted drawer and filtered its six built-ins to Prism Explorer. The launch button closed the drawer and opened Explorer. Two in-memory changes left the declarations and bindings intact. Returning early from the filter left all six apps visible. Returning early during launch closed the drawer but left the route at home. The checks identified the failing action in each case.

The [effects record](intent-effects.json) combines these two observations with the passing observations in the run record on the same candidate digest.

### Every driven control on a settle-only candidate

The in-memory changes above cover two controls. A settle-only candidate covers every driven one. It has the same interface model and the same 95 sealed digests as the candidate (model `blake3:978ec1d1…db65` in both), and the Node verifier reports no finding for it. Its controller differs in two lines: the one action or row action that the page names runs none of its steps. The listener is still installed, still runs and still settles without an error.

Each of the 45 observations was repeated on that candidate with its own operation named. All 45 readings were refused, with no page error. For example `enroll` left `Guest` and `Step 1 of 4`, `unsubscribe` left the subscription stored, `typedField` left the operation list as loaded, and `revoke` left the assistant and its Revoke control in place. The run record holds both readings for every observation under `observed` and `settleOnly.observed`. Each observation starts on an empty simulated ledger.

### Coverage record

The run record's `coverage` has one row per contract: whether a browser drove it, the declared expectations, those no reading covers yet (`missing`), whether the settle-only reading was refused, and for ten of the contracts that were not driven, the reason.

| | Driven | Checked by declaration and digest only |
|---|---|---|
| Actions (62) | 29 | 33 |
| Row actions (24) | 16 | 8 |

For the 41 that are not driven, every declared expectation is listed as missing. Among the former settlement-only contracts these are:

| Contract | Why it was not driven |
|---|---|
| `checkInterop` | the comparison button could not be activated in the fixture page |
| `workspace` | each workspace action needs a private draft or a compile |
| row `drawerPin` | needs a published personal Prism |
| row `video` | the fixture catalog has no video entry |
| row `reset`, `event`, `browserApp` | need a personal app on the app stage |
| row `onboardingUnlink`, `accountUnlink` | need an identity linked through a real issuer |
| row `unlock` | needs a second device key in the vault |

A reading covers a declared expectation only when it reads the same target, and for an attribute the same attribute. The route, the focused control, the opened file chooser and the clipboard have one target each. Where a declaration names its target by a placeholder, six observations map it explicitly in `covers`, for example `{output}` to `set-agent-out`. A regression with two text targets and one reading leaves the unread target missing.

For 24 of the 45 driven contracts a declared expectation is still listed as missing. Most are declared as in-memory state, which the page cannot read directly; the observation reads what that state draws or stores instead, and the settle-only run shows the reading depends on the operation. The rest are unread targets such as `testnet-summary` and the `Installed` text on the install control, notifications, a receipt and a few attributes.

Stated limits: 33 actions and 8 row actions were not driven, and a settling no-op in one of them would not be caught here. The settle-only candidate is a test double selected by a page flag, not a separate build per operation. Testnet was not run on it. Only one machine control was exercised.

## 3. A removed binding and a substituted effect

Two faulty candidates keep the sealed contracts and alter the interface model: one removes the `set-theme-dark` binding, the other replaces the `theme` effect `preferences.theme` with `preferences.font`.

| Candidate | Testnet in the page | Node verifier |
|---|---|---|
| unaltered | 24 of 37 pass; no intent row; J-20 passes | no finding |
| binding removed | 21 of 37; J-06, J-15 and J-20 fail with `intent · theme · INTENT_MISMATCH` | `BINDING_MISSING · theme · set-theme-dark.click · J-06` |
| effect substituted | 21 of 37; J-06, J-15 and J-20 fail with `intent · theme · INTENT_MISMATCH` | `EFFECT_MISMATCH · theme` for J-06 and J-15 |

J-06 owns `set-theme-dark`. J-15 owns other `theme` controls. J-20 is the journey that checks intent contracts. Every other journey kept the verdict it had on the unaltered candidate. The 13 journeys that do not pass on the unaltered candidate were not investigated here; they do not pass in all three runs alike.

Stated limits: in the page, Testnet names the action and the kind of fault, not the control; the Node verifier names the control. A journey reports a fault through a control of that action that is still installed, so a journey whose only control was removed is named by the verifier and by J-20, not by itself. Each contract family also has one passing and one deliberately failing declaration in the run record.
