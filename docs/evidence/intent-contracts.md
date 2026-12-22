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
- [`tests/intent-contracts.mjs`](../../build/dispatch-model/tests/intent-contracts.mjs) builds the candidate and two faulty candidates, drives the controls and runs Testnet on all three.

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

Chrome 159.0.8154.108 drove 20 actions on the candidate. For each, the page state read after the operation matched the declared postcondition, and the same reading was refused against a deliberately wrong declaration. No page error occurred.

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

Machine control: `prism_compile` (the operation behind `build`) rebuilt the candidate with one model edit, and refused the same request against a stale source revision with `STALE_WORKSPACE`.

A first run matched 17 of the 20 and stopped. The three misses were errors in how the test drove the page, not differences from a contract: `finishOnboarding` pressed Enter on a button in a hidden panel, `signIn` used a button inside a closed section, and `build` waited ten seconds for a button that is enabled later. The observations now open the last onboarding panel first, use the account page's sign-in button and wait up to a minute. The machine-control call was also changed to carry one model edit. The Testnet results below were the same in both runs.

### Detecting an action that returns without doing its work

Twelve actions and 24 row actions previously required only that their handlers return. Each now names an expected state, output or receipt. The [additional browser checks](../../build/dispatch-model/tests/intent-effects.mjs) reject settlement alone for all 86 contracts, even if someone adds it back to the list of allowed names.

Chromium opened the emitted drawer and filtered its six built-ins to Prism Explorer. The launch button closed the drawer and opened Explorer. Two in-memory changes left the declarations and bindings intact. Returning early from the filter left all six apps visible. Returning early during launch closed the drawer but left the route at home. The checks identified the failing action in each case.

The [coverage record](intent-effects.json) combines these two observations with the earlier 20 on the same candidate digest. It lists 41 actions and 23 row actions with only static and digest checks. The browser samples cover every contract family. Only one machine control was exercised here. Run the additional checks after `--static` to reuse the existing full-run record on identical bytes.

## 3. A removed binding and a substituted effect

Two faulty candidates keep the sealed contracts and alter the interface model: one removes the `set-theme-dark` binding, the other replaces the `theme` effect `preferences.theme` with `preferences.font`.

| Candidate | Testnet in the page | Node verifier |
|---|---|---|
| unaltered | 24 of 37 pass; no intent row; J-20 passes | no finding |
| binding removed | 21 of 37; J-06, J-15 and J-20 fail with `intent · theme · INTENT_MISMATCH` | `BINDING_MISSING · theme · set-theme-dark.click · J-06` |
| effect substituted | 21 of 37; J-06, J-15 and J-20 fail with `intent · theme · INTENT_MISMATCH` | `EFFECT_MISMATCH · theme` for J-06 and J-15 |

J-06 owns `set-theme-dark`. J-15 owns other `theme` controls. J-20 is the journey that checks intent contracts. Every other journey kept the verdict it had on the unaltered candidate. The 13 journeys that do not pass on the unaltered candidate were not investigated here; they do not pass in all three runs alike.

Stated limits: in the page, Testnet names the action and the kind of fault, not the control; the Node verifier names the control. A journey reports a fault through a control of that action that is still installed, so a journey whose only control was removed is named by the verifier and by J-20, not by itself. Each contract family also has one passing and one deliberately failing declaration in the run record.
