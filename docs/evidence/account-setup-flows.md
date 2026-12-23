# Account Setup Workflows (`--account-setup-flows`)

Optional composable successor step built directly on `combined-browser` (`72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800`) that moves all 9 remaining workflow functions in `runtime.accountSetup` (`src/account-progress.js` & `src/account-links.js`) into declarative `flows` + `flowWrites`. `72effce9` and all existing measured images remain untouched.

## Build & Pins

| Field | Value |
|---|---|
| Step flag | `node bootstrap/measured-operands.mjs --account-setup-flows` |
| Parent image | `72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800` (`7,996,987` B) |
| Child image | `f826a3377133809ac6a9ad4b2834c08afcadbfea43379ecfd9e12c4c4e284495` (`8,029,576` B, `+32,589` B over `72effce9`) |
| Size headroom | `359,031` B below `8,388,607` B |
| Flow rules SHA-256 (`flowRules`) | `178be5ca3d8cb64a9d29d8fe6591b165affa3c293836a2f6565c4956e1b3def7` |
| Compiler BLAKE3 guard (`flowCompiled`) | `0b379ba3bff8767d9659fdc2f466b79fcc2db2b541529f97444c67a543203397` |
| Worker (`/artifacts/edge-translator-shim.js`) | Unchanged from `72effce9` |
| Native vs portable rebuild | Identical byte-for-byte |

## Design

- **9 declarative flows with strict `flowWrites` allowlists:** `renderAccountProgress`, `accountProgressReceipt`, `checkHandleLive`, `hydrateUserAccountFromRekor`, `enrollNewUserAccount`, `getOidcLinkNonce`, `commitAccountUpdate`, `linkOidcIdentity`, `toggleOnboardingSkip`.
- **Zero nested closures & zero domain rules in `setupVal`:** Generic expression evaluator (`and`, `or`, `nullish`, `if`, re-entrant `find`/`filter`/`some`/`map` with `try`/`finally` binding save-restore, strict `prop` access matching JS property throws).
- **Strict write enforcement in `setupPut`:** Explicit allowlists for `state.*`, `profile.*`, and per-flow locals (rejecting dotted local paths and undeclared keys with `Error('Forbidden setup (state|flow) write ...')`).
- **Self-sentinel & no runtime `RegExp`:** `setupSync` and `setupRun` use themselves as the internal no-return sentinel; `rethrow: true` preserves `hydrateUserAccountFromRekor`'s catch-cleanup-rethrow behavior; zero runtime `RegExp`.

## Callback Inventory (`runCrossOsUserInteropCheck`)

- **Total:** `52 → 44` (`-8`; `mixed: 0`, `model: 0`), all `44` unreviewed/counted pending independent review (`f826a337` is intentionally not added to `host-sites.mjs`).
- **Byte-identical vs `72effce9`:** Indices `0..26` (`runCrossOsUserInteropCheck`, `identityReceipt`, `setupIs`..`progressMatches`) and `37..39` (`copyTextWithFeedback`, `b64uD`, `decodeJwtPayloadUnsafe`).

## Verification

- `node tests/account-setup-flows.mjs` (native & `--portable`): `8,000` differential cases vs `72effce9` (`different: 0`), `9/9` flow substitution mutations (`silent: []`), `4` `setupPut` write-refusal controls, `6` compiler-guard refusals (`BAD_CONTROLLER_PROJECTION`), and `25` tampered-helper refusals.
- `node tests/stage.mjs --bundle build/account-setup-flows.json` (native & `--portable`): `16` script chunks (`refusals []`) and `86` independent frame, statement, and model admission checks.
