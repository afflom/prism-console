# Default journey fallback in `readbackAct`

`--readback-default` is an optional variant on `combined-browser` (`72effce9`).
It moves `readbackAct`'s unmapped-kind fallback (`observeContinuity`) into
`runtime.journeyReadback.defaultKind` (`models/readback-default.json`). All
existing pinned images (`eccf7716`, `9cd89c0f`, `3eb80adf`) are unchanged.

| | |
|---|---|
| Parent | `72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800` |
| Image | `b3f77dee27cbacaef22be599d2b576e5a5fe840de575bddb13066a1f8a0459f4` |
| Bytes | 8,048,869 (+482 over `eccf7716`; 339,738 free) |
| Rules | `da7b19832f96b5780c96ed28280ca129d56e39e4b0477f81269f46b1a0177513` |
| Compiled | `fafc29ad3ee8a9ecb31f73ae98f2fe7dbebbd7f46356763c7bfc6aef0e42c91f` |
| Changed helper | `readbackAct` (`16aecb41867d886eb8c00972d19abe4721cc737b1855b4d22fac6cb3de4bf8fa`) |
| Run | `node bootstrap/measured-operands.mjs --readback-default` |

## Behavior & composition

`installReadbackDefault` in `build/dispatch-model/bootstrap/readback-flows.mjs`
is a drop-in replacement for `installReadbackFlows` in future compositions.
For `callJourney`, it looks up `readback.kinds[a]` via `Object.hasOwn`, falls
back to `readers[readback.defaultKind]` via `Object.hasOwn` (including
`continuity: observeContinuity`), and throws `Unknown readback journey <a>`
when `defaultKind` itself is missing or invalid.

The worker is byte-identical to `combined-browser` (`72effce9`). Only
`readbackAct` (and the `readback` JSON blob) differs from `readback-flows`
(`eccf7716`). `readbackAct` remains open for independent review.

## Checks

- Both native and portable engines emitted the identical `8,048,869`-byte image.
- `tests/readback-default.mjs`: verified exact model and AST diff, `defaultKind`
  routing across all 6 readers (`delegation`, `handoff`, `personal`, `account`,
  `review`, `continuity`), unmapped / unknown-mapped / prototype keys, invalid
  and missing `defaultKind` refusals, timer forwarding, tampered `readbackAct`
  refusal, and 4 compiler guard refusals (`BAD_CONTROLLER_PROJECTION`) across
  both engines.
- `tests/journey-readback.mjs 4000 build/issuer-transport.json build/readback-default.json`:
  `{ sessions: 81079, different: 0, earlier: 1068 }`.
- `tests/stage.mjs --bundle build/readback-default.json` (native and
  `--portable`): 16 chunks, `refusals []`, 86 checks each.
- `tests/readback-flows.mjs`: prior `eccf7716` variant remains unchanged.
