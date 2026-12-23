# Account Workflows (`--account-flows` / `prism.account.control.v5`)

Optional composable successor step on `issuer-transport` (`e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536`) that moves the 9 remaining hardcoded workflow functions in `delegationResults` into `runtime.accountControl.flows`. Existing measured images (`e78f20a3`, `51a56416`, etc.) are unchanged.

## Build & Pins

| Field | Value |
|---|---|
| Step flag | `node bootstrap/measured-operands.mjs --account-flows` |
| Parent image | `e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536` (`8,316,762` B) |
| Child image | `201db9530fb5dbf874d4b80bcbe49e8fa4a763585cc12e860b0af221b18a22f2` (`8,337,414` B, `+20,652` B) |
| Size headroom | `51,193` B below `8,388,607` B |
| Model type | `prism.account.control.v5` |
| Default rules SHA-256 | `c487322cc101ef543b12f434bc85afe73da797d3d5e70a2d3b36630041ea9b82` |
| Compiler BLAKE3 guard | `7d26e06a02f994f34575f6a444132679117962c5845d2cb76d158003ed9212d6` |
| Worker (`/artifacts/edge-translator-shim.js`) | Unchanged from `e78f20a3` |
| Native vs portable rebuild | Identical byte-for-byte |

## Scope & Callback Delta

- **Model (`models/account-flows.json`):** 10 declarative flows (`readOwn`, `contact`, `linked`, `unlink`, `signQuery`, `assistant`, `observe`, `register`, `generate`, `agents`).
- **Runner (`src/account-flows.js`):** 5 flat, zero-closure interpreter functions (`accountPut`, `accountVal`, `accountAct`, `accountSync`, `accountRun`) plus 9 thin entrypoints (`readOwnAccount`, `markContact`, `markLinked`, `unlinkOidcIdentity`, `testTemporaryAssistant`, `observeDelegation`, `registerAssistantToAccount`, `generateAndRegisterAgent`, `loadConnectedAgents`). No top-level sentinel variable is added (`accountRun` itself acts as the internal no-return sentinel). No runtime `RegExp(...)` construction is used.
- **Preserved unchanged:**
  - All 13 pre-flow helpers (`accountIs` through `delegatedQuery`, including v4 transport).
  - All 18 post-flow helpers (`setOnboardingStep` through `renderAccountView` and the `change` listener).
- **Callback count (`delegationResults`):** `59 → 45` (`-14` callbacks; `mixed: 0`, `model: 0`). The 9 replaced workflow functions and their 19 nested closures (`28` callbacks total) are replaced by the `14` flat functions above.
## Independent callback review

The reviewer rebuilt the exact child above and checked the emitted
`/manager-app.js` against the ten flows. The nine entrypoints dispatch
fixed flow names and arguments. `accountSync` and `accountRun` interpret
the flow instructions. Those eleven adapters and thirty unchanged
helpers receive credit on this exact child. The test compares the full
ordered inventory of the 31 unchanged callbacks, including the open
listener, and checks the other groups on both assets against the parent.

Four callbacks still need work. `accountPut` accepts dotted write paths,
`accountVal` chooses identity, proof, role and agent defaults,
`accountAct` chooses when to trim and clear a field, and the change
listener decides when to capture an identity. The open count in
`delegationResults` falls from 29 to 4. Across the distribution it
falls from 335 to 310. These counts apply only to this comparison.
The combined browser image `72effce9` needs its own review.

Run `node tests/account-flows.mjs` and repeat with `--portable`.
For each of 41 reviewed callbacks the test changes the body digest
and the source location separately, requiring all 82 substitutions to
fail. This review grants no release or publisher acceptance.

## Replaced Workflow Functions (9)

| Entrypoint | Flow | Mode |
|---|---|---|
| `readOwnAccount` | `readOwn` | async |
| `markContact` | `contact` | sync |
| `markLinked` | `linked` | sync |
| `unlinkOidcIdentity` | `unlink` | async |
| `testTemporaryAssistant` | `assistant` (+ `signQuery`) | async (sync preamble before first `await`) |
| `observeDelegation` | `observe` | async |
| `registerAssistantToAccount` | `register` (v2 roster/replaceAgent/registered checks) | async |
| `generateAndRegisterAgent` | `generate` (v2 unlocked/same checks) | async |
| `loadConnectedAgents` | `agents` | async (sync commit when locked) |

## Verification

- **Differential comparison (`tests/account-flows.mjs`):** `8,000` seeded random + crafted fault cases (`assistant: 1358`, `unlink: 1328`, `observe: 890`, `register: 482`, `account: 458`, `profile: 450`, `agents: 448`, `photo: 444`, `query: 435`, `step: 432`, `mark: 431`, `wizard: 426`, `generate: 418`) plus a deterministic `replaceAgent` collision case — **0 differences** between `e78f20a3` and `201db953`.
  - During testing, case `117` (`assistant`) caught a `try`/`finally` propagation bug where `accountRun` swallowed errors from the inner `try` when `row.catch` was omitted. Fixed in `src/account-flows.js` (`if (!row.catch) throw error;`) and added explicit `"catch": []` to the 4 swallowing `try` blocks (`unlink` ×2, `assistant` outer, `agents`).
- **Flow-model substitution sensitivity:** `49/49` representative decision mutations across all 10 flows detected (`silent: []`).
- **Editable controls preserved:** `setProfilePhotoSize` (`[96, 320]`) and `setProfileInitials` (`[1, 4]`) accepted boundary values and refused out-of-range/non-integer/null inputs on both native and portable engines.
- **Compiler guard & verifier refusals:** All `10` targeted mutations across `runtime.accountControl.flows` failed both `accountControlPart` (`/Unreviewed account rules/`) and WASM `rebuild_workspace` (`BAD_CONTROLLER_PROJECTION`).
- **Tampered-helper refusals:** Injecting `void 7;` into all `29` `FunctionDeclaration` entries in `delegationResults` failed `runtimeReview` (`/Changed account helper/`).
- **Staging (`tests/stage.mjs --bundle build/account-flows.json`):** Native and portable both passed `15` script chunks (`refusals []`) and `86` independent frame, statement, and model admission checks.
