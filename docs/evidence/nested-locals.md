# Shorter names in nested functions

The earlier passes shorten names declared at the top of a function. This one also
shortens names in nested functions, blocks and destructuring. It is the last size pass,
[`bootstrap/nested-locals.mjs`](../../build/dispatch-model/bootstrap/nested-locals.mjs).
**It roughly doubles the room left for the two evidence documents.**

| Starting image | Bytes before | Bytes after | Room before | Room after |
|---|---|---|---|---|
| `4931d293` | 8,353,955 | 8,314,471 (`a2abaccb…`) | 35,066 | 74,550 |
| `9add5e89`, with [release selection](release-selection.md) | 8,353,529 | 8,316,739 (`53dfb4d4…`) | 35,492 | 72,282 |

The current estimate for both documents is 29,535 bytes.

## What it changes

Only names of locals in complete functions of the console and the edge translator. The
model, the Wasm and every projected part stay the same. The library pointer and the four
files that carry module digests move with it.

It leaves these alone:

- Functions with a callback that has an exact reviewed digest: the reviewed sites in
  `host-sites.mjs`, the surface and signing helpers, and the handoff and release
  selection helpers. [`reviewed-owners.mjs`](../../build/dispatch-model/verifier/reviewed-owners.mjs)
  collects them from the pins themselves.
- `execEffect`, `runKernelRequest` and `compareIsolated`, because #35's
  `testnet-ledger.mjs` finds its places in them by their text.
- Any name that also reads something outside its function, names in a `{name=value}`
  pattern, `var` names, classes, and functions that use `arguments` or `eval`.

## Why nothing else can change

- The pass restores the names in its own output and compares the whole syntax tree with
  the input.
- A [separate check](../../build/dispatch-model/tests/nested-locals.mjs) with its own
  scope code numbers every declaration in both modules. All 25,068 uses in the console
  and 10,352 in the translator reach the same declaration as before, and every outside
  name keeps its spelling.
- 12 small programs that a careless rename would break give the same results. The check
  also notices three planted faults: a captured name, a renamed outer name and a changed
  key.
- 26 reviewed functions in the console and 8 in the translator are byte for byte the
  same. `runtimeReview` accepts both images with the existing pins.
- `tests/stage.mjs` passed 86 native and 86 portable checks on `53dfb4d4`.
- The [release comparison](release-selection-combined-short-native.json) against
  `4931d293` passed on 300 signed ledgers and all 37 rules.
- #35's `testnet-ledger.mjs` applied without a change. #30's journey ran on that private
  image, `b1c6e605…`, on the native engine: the console compiled, uploaded, reopened and
  rebuilt a release, and all 392 staged records matched.

The approvals of single callbacks on `4931d293` and `b0e2a65d` name those exact modules,
so they do not carry over. Those callbacks count as open again on a shortened image
until the same review is repeated there.

## Run it

It takes any built image. Later changes such as the measurement readers need no edit
here, unless they add a new list of reviewed digests.

```sh
node bootstrap/nested-locals.mjs --bundle build/lexical.json --out build/lexical-short.json
node tests/nested-locals.mjs lexical
node --expose-gc tests/stage.mjs --bundle build/lexical-short.json
```

## Not covered

- Chromium.
- The portable engine for #30's journey on this image.
- `b0e2a65d` and later builds. This was measured on `4931d293`.
