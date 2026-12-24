# Account Workflows Policy Follow-Up (`--account-flows-policy` / `prism.account.control.v6`)

Optional composable successor step built directly on `issuer-transport` (`e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536`) that resolves all 4 follow-up items raised in the independent review of `201db953` (`#8#issuecomment-8006423415`). `201db953` (`--account-flows`, `prism.account.control.v5`) and all existing measured images remain completely untouched so in-flight carryover checks on `201db953` stay valid.

## Build & Pins

| Field | Value |
|---|---|
| Step flag | `node bootstrap/measured-operands.mjs --account-flows-policy` |
| Parent image | `e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536` (`8,316,762` B) |
| Child image | `9a772b42e5310a9d6c64f08434a14d2d932efa6fe2b61aff1d6b3ebd0c2f30ad` (`8,341,984` B, `+25,222` B over `e78f20a3`, `+4,570` B over `v5`) |
| Size headroom | `46,623` B below `8,388,607` B |
| Model type | `prism.account.control.v6` |
| Default rules SHA-256 | `6b32c2af4f8289e0dbd97edfff9fdec6a1ab485dfa45bceec7c0d3c1fd413d45` |
| Compiler BLAKE3 guard | `1581069b2bffc3a607d463eaf5c236a4b605f69ed3e541e3dedc8f377da9bdf4` |
| Worker (`/artifacts/edge-translator-shim.js`) | Unchanged from `e78f20a3` |
| Native vs portable rebuild | Identical byte-for-byte |

## Resolution of the 4 Review Items (`#8#issuecomment-8006423415`)

1. **No domain rules inside `accountVal`:** Replaced all 12 domain-specific ops from `v5` (`pickRole`, `proven`, `findId`, `countId`, `keepOtherIds`, `exactIds`, `agentMatch`, `hasGranted`, `revokeAgent`, `matchAgents`, `isUnlinked`, `hasRecord`) with generic, re-entrant expression ops (`if`, `includes`, `merge`, `sameId`, `sameRec`, `find`, `count`, `filter`, `some`, `every`, `map`) using `try`/`finally` save-restore for loop bindings. Role fallback, proof guard, identity matching, and agent grant/revocation rules now live declaratively in `models/account-flows-policy.json`.
2. **Explicit write allowlists in `accountPut`:** Added `flowWrites` (`state: ["liveActorClaims", "userAgentsList"]` plus per-flow `flows.<name>` output lists). `accountPut(flow, facts, path, value)` refuses any unlisted `state.*` destination, any dotted local path (including removing `evidence.steps` in `observe`), and any unlisted flow local (`/Forbidden account (state|flow) write/`). Loop variable `item` in `each` also routes through `accountPut`.
3. **Explicit `takeField` effects:** In `unlink`, `takeField` takes explicit options `{"trim": true, "clear": true}` from the model rather than unconditionally trimming and clearing every field.
4. **Model-bound audience event listener:** Added `audienceEvent: {"type": "change", "flow": "captureAudience"}` and the `captureAudience` flow. Replaced the inline `change` listener with `document.addEventListener(accounts.audienceEvent.type, event => accountSync(accounts.audienceEvent.flow, {control: event.target}))`.

## Callback Inventory (`delegationResults`)

- **Total:** `59 → 45` (`-14`; `mixed: 0`, `model: 0`), all `45` unreviewed/counted until independently reviewed by someone other than the author.
- **Unchanged vs `e78f20a3`:** All `13` pre-flow helpers (`accountIs`..`delegatedQuery`) and all `17` post-flow display helpers (`setOnboardingStep`, `restoreAudience`..`renderAccountView`).
- **Unchanged vs `v5` (`201db953`):** All `9` entrypoints (`readOwnAccount`, `markContact`, `markLinked`, `unlinkOidcIdentity`, `testTemporaryAssistant`, `observeDelegation`, `registerAssistantToAccount`, `generateAndRegisterAgent`, `loadConnectedAgents`).
- **Updated vs `v5`:** Only `accountPut`, `accountVal`, `accountAct`, `accountSync`, `accountRun`, and the 1 audience event listener callback (`3defd08a8368...`).

## Verification

- `node tests/stage.mjs --bundle build/account-flows-policy.json`: Native and portable both passed `15` script chunks (`refusals []`) and `86` independent frame, statement, and model admission checks.
- `node tests/account-flows-policy.mjs` (native & `--portable`): `8,000` seeded/crafted differential cases + deterministic `replaceAgent` collision case, `57` substitution mutations across all 11 flows + `takeField` + `audienceEvent` (`silent: []`), `4` explicit `accountPut` write-refusal controls, editable `setProfilePhotoSize` (`[96, 320]`) & `setProfileInitials` (`[1, 4]`), `10` compiler-guard refusals (`BAD_CONTROLLER_PROJECTION`), and `29` tampered-helper refusals (`/Changed account helper/`).
