# Readback Workflows (`--readback-flows`)

Optional composable successor step built directly on `combined-browser` (`72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800`) that moves all 17 workflow functions in `src/journey-readback.js` (`recordAccountAction` group) into declarative `runtime.journeyReadback` (`flows` + `flowWrites`). `72effce9` and all existing measured images remain untouched.

## Build & Pins

| Field | Value |
|---|---|
| Step flag | `node bootstrap/measured-operands.mjs --readback-flows` |
| Parent image | `72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800` (`7,996,987` B) |
| Child image | `eccf7716b625c1ed25f756062a3cd2d6d73d5839d64a42b5e56a7d1c38b6be05` (`8,048,387` B, `+51,400` B over `72effce9`) |
| Size headroom | `340,220` B below `8,388,607` B |
| Flow rules SHA-256 (`flowRules`) | `f85ff6a88b3b0da3a10b2c91eaff530a7a01c614dcd6e1439c8f9d01c4b490dd` |
| Compiler BLAKE3 guard (`flowCompiled`) | `ddaee1cde9e79c47b82be30578bbce4a9bf091d896225edaad20afd0e1b00629` |
| Worker (`/artifacts/edge-translator-shim.js`) | Unchanged from `72effce9` |
| Native vs portable rebuild | Identical byte-for-byte |

## Design

- **33 declarative flows with strict `flowWrites` allowlists:** All 17 top-level readback workflow functions (`recordAccountAction`, `observeAccount`, `checkPersonalStatement`, `recordPersonalCommit`, `stageAction`, `observePersonal`, `proposalHead`, `checkedParent`, `requireCurrentReview`, `assemblyReadback`, `inspectHandoff`, `finishGraphHandoff`, `observeHandoff`, `observeJourney`, `observeContinuity`, `summarizeJourneys`, `observeReview`) and `readbackReport` are expressed as `33` flows in `models/readback-flows.json` with a matching `flowWrites` allowlist per flow.
- **Zero domain rules in `readbackVal`:** Generic expression evaluator with re-entrant `if`, `and`, `or`, `find`, `count`, `filter`, `map` (using `try`/`finally` save-restore for loop bindings), `Map`-preserving `tally`/`keys`/`hasOwn`/`at` (preventing `null` → `"null"` key coercion), strict `prop` access matching JS property throws, strict non-array refusal in `map`/`tally`, and `isUndef`.
- **Strict write enforcement in `readbackPut`:** Rejects any dotted local path and any undeclared flow write with `Error('Forbidden readback flow write <flow>.<path>')`, including `each` loop `item` bindings.
- **Self-sentinel & no runtime `RegExp`:** `readbackSync` and `readbackRun` use themselves as the internal no-return sentinel (unwrapped on sub-flow returns); no runtime `RegExp` is constructed.

## Callback Inventory (`recordAccountAction`)

- **Total:** `99 → 68` (`-31`; `mixed: 0`, `model: 0`), with all `68` callbacks unreviewed/counted pending independent review (`eccf7716` is intentionally not added to `readbackImages` in `verifier/host-sites.mjs`).
- **Byte-identical vs `72effce9`:** All `17` primitive callbacks (`readbackRule`..`readbackCall`) and all `28` `releaseReview` callbacks (matching `[name, sha256]`), plus `accountPage`, `stageObservation`, and `handoffActions`.
- **Replaced workflow slice:** `53 → 22` callbacks (`-31`).

## Verification

- `node tests/journey-readback.mjs 12000 build/issuer-transport.json build/readback-flows.json`: `{ sessions: 89079, different: 0, earlier: 1247 }`.
- `node tests/readback-flows.mjs` (native & `--portable`): pinned `72effce9` & `eccf7716`, worker unchanged, callback delta `99 → 68` (`reviewed: 0`), `33/33` flow substitution mutations detected (`silent: []`), `3` explicit `readbackPut` write-refusal controls, `6` compiler-guard refusals (`BAD_CONTROLLER_PROJECTION`), and `34` tampered-helper refusals (`/Changed readback helper/`).
- `node tests/stage.mjs --bundle build/readback-flows.json` (native & `--portable`): `16` script chunks (`refusals []`) and `86` independent frame, statement, and model admission checks.
