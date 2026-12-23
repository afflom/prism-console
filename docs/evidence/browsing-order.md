# The orders and field lists of the browser in the model

`--browsing-order` continues from [issuer-transport](issuer-pages.md)
`e78f20a3`. It gives
`aed2bfaa6a19fe76ddde607168ca7fede0e3284c82e9347e4c436f7073502fa4`,
8,323,896 bytes, with 64,711 left before the evidence documents. Both engines
rebuild it byte for byte. The worker doesn't change.

## What moved

The [first step](browsing.md) left some choices written out in 11 functions.
They are now rows of `runtime.browsing`, from
[browsing-order.json](../../build/dispatch-model/models/browsing-order.json).

| Rows | What they say |
| --- | --- |
| `flows` | the order of the steps to open an address, start an app, send it an event, add a stream and refresh after a sync |
| `records` | for a personal app, a stream entry and the proof text: which field each value comes from, in which order, and what stands there when all are empty |
| `item`, `stream`, `value` | the fields that give an entry its type, category, title, list, label and link, and the element of each part |
| `sources` | which addresses are read as a file |
| `reader.sections`, `reader.app` | the sections of the reader, and when it offers to start an app |

Four new functions apply them: `browseFlow` runs the named steps in turn,
`browseRecord` makes one record, `browseSource` finds the first row that fits an
address, and `browseMake` makes one element.

The checks before an app is shown are the steps `emission`, `body`, `model` and
`receipt` of `flows.check`. The compiler refuses a list without one of them,
because it accepts only the reviewed rules.

## Results

- **Same behavior:** 20,000 random sessions give the same calls, page, stored
  values, state and errors as `e78f20a3`. The sessions run one operation at a
  time. They don't cover two that overlap.
- **Each value matters:** COUNT changes to the rules each change a session.
- **Refused:** the release review refuses 41 altered functions and 3 altered
  rules. The compiler refuses 2 altered rules on both engines.
- **Release checks:** 86 staging checks per engine and the ownership review pass.
- **Reviews:** `composed-review.mjs --browsing-order` finds that only the 15
  functions and the rules differ, and that every approved callback is the same.
- **Not run:** Chromium.

## Please review

The 15 functions. The steps are now separate small functions, so this image
counts 549 open callbacks, 50 more than `e78f20a3`, in the same 15 groups.

## Replay from build/dispatch-model

```sh
node bootstrap/measured-operands.mjs --browsing-order
node tests/browsing.mjs 20000 --rules build/issuer-transport.json build/browsing-order.json
node tests/setup-refusals.mjs --browsing-order
node tests/setup-refusals.mjs --browsing-order --compiler
node tests/composed-review.mjs --browsing-order
```

`tests/browsing.mjs` takes a part such as `0/4`, so four runs can share the work.
