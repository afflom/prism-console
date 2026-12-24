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

## Independent interaction review

The corrected build at 090a7370 checks that the edge worker is unchanged.
Both engines reproduced f302d30c. Both passed 17 chunks and 86 staging checks.
From build/dispatch-model with the parent and child images, run

```sh
node tests/interaction-context.mjs
node tests/interaction-rules.mjs 8000 --interaction-policy
node tests/installed-intents.mjs --interaction-policy
node tests/interaction-policy.mjs
```

The changed source objects returned the same values as the old closures in
2,176 comparisons. All 17 reads were exercised across 64 contexts in both
orders with changed state. Graph and delegation checks exercised prepared
statements, signer and trust changes, revised operations and one-time
consumption. Twelve invalid actions failed. The 8,000 interaction sessions
had zero differences, including 193 drawer sessions. Chromium exercised
163 listeners and 33 row controls, rejected 95 omissions and attributed
315 faults.

The four earlier approvals stay withdrawn. The replacement review covers
16 callbacks in the template, prepare, submit and event interpreters and
two identical no-op rejection handlers. The latter are bound to their
individual service worker and custody statements and exact source
positions. The verifier rejected 36 digest or location changes and both
missing statements. This image has zero mixed sites and zero open
callbacks in roleLabel, 749 reviewed and 65 still open across the whole
component. The release composition requires a separate measurement.

## Combined interaction and issuer build

Starting from shared-exchange a33da371, use the corrected unchanged-worker
check from 090a7370. The manager changes because it contains the emitted
event inputs. The edge worker must stay byte-identical.

```sh
node bootstrap/measured-operands.mjs --shared-interactions
node tests/stage.mjs --bundle build/shared-interactions.json
node tests/interaction-policy.mjs --shared-interactions
node tests/interaction-policy.mjs --shared-interactions --compiler
node tests/interaction-rules.mjs 8000 --shared-interactions
node tests/installed-intents.mjs --shared-exchange
node tests/installed-intents.mjs --shared-interactions
```

Both engines emitted 7199852d9fb6b197acc9ac00bf8b8a3db9a66ca0572744880a625d6179a3b7c2
(8,212,652 bytes, 175,955 free). Each passed 86 staging checks.
The standalone build reproduced f302d30c. The combined build has 17
single-context inputs, 84 modeled callbacks in roleLabel and no mixed
callback. Four changed callbacks lost prior approvals. Before independent
interaction review the combined count was 765 reviewed and 32 open.

All 8,000 paired sessions matched, including 193 drawer sessions. Chromium
on each image checked 163 listeners, 33 row controls, 95 missing bindings,
315 attributed faults and 326 individual listener changes. On shared-exchange
alone, a separate 8,000 probe comparison against shared-enrollment also
found zero differences.

### Independent review of the combined build

Both engines reproduced 7199852d and passed the 86 staging checks. To
repeat the independent review on that image, run

```sh
node tests/interaction-context.mjs --shared-interactions
node tests/interaction-policy.mjs --shared-interactions
node tests/interaction-rules.mjs 8000 --shared-interactions
node tests/installed-intents.mjs --shared-interactions
```

All 2,176 source comparisons matched. Both transaction paths passed and
12 invalid actions failed. The verifier rejected 36 digest or location
changes and both removals of enclosing statements. All 8,000 sessions
matched, including 193 drawer sessions. Chromium reproduced the listener,
row control, omission and fault counts above.

With the 18 reviewed sites, the combined build has 783 reviewed callbacks,
none mixed and none open in roleLabel. The 14 remaining model targets are
in browserSamples (9), runCrossOsUserInteropCheck (4) and
ensureLocalCustodyKey (1). This count applies to 7199852d only.

## Setup and identity regression controls

Both engines rejected the five interaction policy changes on 7199852d.
Use these checks to separate setup operations from the identity lookup
callbacks. The latter are reached during the inter-installation check.

```sh
node tests/account-setup.mjs 8000 --retained build/shared-enrollment.json build/shared-interactions.json
node tests/identity-exchange-review.mjs 8000 build/shared-interactions.json --parent=build/shared-enrollment.json
node tests/identity-exchange-review.mjs 240 build/shared-interactions.json --parent=build/shared-enrollment.json --setup-controls
node tests/worker-dispatch-review.mjs 4000 --page --image=shared-interactions
```

The two setup pages matched on all 8,000 cases including message text.
The identity suite compared 8,000 worker responses and 8,000 page outcomes
with its independent conditions, then matched the parent on 3,000 request
logs and reports. The 4,000 entry cases passed including forwarding the
named identity binding. The direct projection test supplies the binding
itself and therefore cannot detect a change to its name.

The short control run detected a forced query that should have been skipped
and a failed optional query that should have been caught. One lookup mutation
in the longer run made no observable difference. The false arm of
`either(accountOk, profileOk, accountOk)` already receives a false account
decision, so a missing field there is also falsy. Forcing that arm true
changed the outcome. The control requires that difference.

For the custody fallback run `node tests/namespace-page.mjs --shared-interactions`.
The parent and child emitted the same refresh function. Seven ordinary paths
and 20 invalidations passed. A failed key lookup passed a null key to the
request adapter only while the signer, credential, lock and request ticket
were current. Removing the fallback changed the observed events. Nine changes
to the personal namespace policy were refused. The unmodeled fallback stays
open on this image.
