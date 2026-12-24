# Interaction sources and remaining `roleLabel` policy

`--interaction-policy` is an optional additive step on `shared-enrollment`
(`5c182ab6`). It lifts all 17 `eventInputs` functions in `compiler.driverModule`
from `arity: 0` to `arity: 1` taking an explicit `sourceContext`, turning
`interactionSources` into a pure model-derived `const` object and eliminating
the sole `mixed` callback on the image (`mixed: 1 → 0`, `model: 84`). It also
moves the remaining `roleLabel` choices (`template`, `queries`, `profile.patch`,
`focus`, `pin`, `bookmark`, `download`) into `runtime.interactionRules`
([extension](../../build/dispatch-model/models/interaction-policy.json)) under
`BAD_CONTROLLER_PROJECTION`. The edge worker is byte-identical to `5c182ab6`.

| | |
|---|---|
| Parent | `5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2` |
| Image | `f302d30c5b57c7e26a0fdd4cd8dcf51b94156be5404cd4bbecba22593b366007` |
| Bytes | 8,169,936 (+3,243 over `5c182ab6`; 218,671 free) |
| `interactionPolicyLayout` | `ea1264d876d7b5744dcf93d8606bb79e16496b42dabbd24e0e467b2442d930c7` |
| `rules` | `7e070fc255dbfd822a24133d177e8d7e0f89ad8a498cace6d8be126f1114d43e` |
| `compiled` | `114e04891f7b05340a801949008fd3d5b05688fccbebe951d0e6388839a95c15` |
| Run | `node bootstrap/measured-operands.mjs --interaction-policy` |

The four previously reviewed callbacks whose bodies changed (`described`, its
inner predicate `3125fea4`, `value`, and the `containFocus` filter `c131f7e0`)
are honestly withdrawn on this image and left open for independent review along
with the remaining `roleLabel` callbacks.

## Checks

- Both native and portable engines emitted the identical `8,169,936`-byte image.
- `tests/interaction-rules.mjs 8000 --interaction-policy`: `different 0`.
- `tests/interaction-policy.mjs`: `mixed: 0`, `model: 84`, all 17 `eventInputs`
  at `arity: 1`, 4 changed reviews withdrawn, renamed-policy execution across
  every new field in `models/interaction-policy.json`.
- `tests/interaction-policy.mjs --compiler`: both engines rejected all 5
  mutations with `BAD_CONTROLLER_PROJECTION`.
- `tests/stage.mjs --bundle build/interaction-policy.json`: native & portable
  both passed 17 chunks and 86 checks.
