# Account Workflows Session Guard (`--account-flows-session` / `prism.account.control.v7`)

Optional composable successor step built directly on `issuer-transport` (`e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536`) that resolves the stale `agents` reply handoff flagged in `#8#issuecomment-8008078933`. Leaves `201db953` (`v5`), `9a772b42` (`v6`), and all existing measured images untouched.

## Build & Pins

| Field | Value |
|---|---|
| Step flag | `node bootstrap/measured-operands.mjs --account-flows-session` |
| Parent image | `e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536` (`8,316,762` B) |
| Child image | `990129c22f749ca76ae696eaecd393e03467046524f688a6eaccfac92e00082d` (`8,342,694` B, `+25,932` B over `e78f20a3`, `+710` B over `v6`) |
| Size headroom | `45,913` B below `8,388,607` B |
| Model type | `prism.account.control.v7` |
| Default rules SHA-256 | `9233ea00b7c26d19ec3e7067f1596b5bc7f13f3d565d313c3ffc5e28a49f6077` |
| Compiler BLAKE3 guard | `19a937027f5c23d2b0e2bfaee06353792bf75bf4867774bdd446617bf29c1d23` |
| Worker (`/artifacts/edge-translator-shim.js`) | Unchanged from `e78f20a3` |
| JavaScript delta vs `v6` (`9a772b42`) | **Zero** (`src/account-flows-policy.js` reused verbatim; all `45/45` callbacks byte-identical to `v6`) |
| Native vs portable rebuild | Identical byte-for-byte |

## Change vs `v6` (`9a772b42`)

Only `flows.agents` and `flowWrites.flows.agents` changed (`owner` added to allowlist):

- Captures `owner = ["identity"]` before calling `gqlFull`.
- If locked or signed out at entry (`["or", ["locked"], ["not", "owner"]]`), sends zero `gqlFull` requests, clears `state.userAgentsList` to `[]`, renders account, and returns.
- After `gqlFull` resolves (and in `catch`), checks `["or", ["locked"], ["neq", ["identity"], "owner"]]` and returns immediately before either `state.liveActorClaims` or `state.userAgentsList` is written — preserving any new-session data.

## Callback Inventory (`delegationResults`)

- `59 → 45` (`-14`; `mixed: 0`, `model: 0`), all `45` unreviewed/counted pending independent review.
- **45/45 callbacks byte-identical to `v6` (`9a772b42`).**

## Verification

- `node tests/account-flows-session.mjs` (native & `--portable`): `6` explicit session-handoff tests (same-session success, `switch` empty/populated, `locked` empty/populated, `switch`+error catch preservation, locked/signed-out entry), `8,000` differential cases + deterministic `replaceAgent` collision, `59` substitution mutations across all 11 flows + `agents` session guards (`silent: []`), `4` `accountPut` write-refusal controls, editable bounds (`[96, 320]` / `[1, 4]`), `10` compiler-guard refusals (`BAD_CONTROLLER_PROJECTION`), and `29` tampered-helper refusals.
- `node tests/stage.mjs --bundle build/account-flows-session.json` (native & `--portable`): `15` script chunks (`refusals []`) and `86` independent checks.
