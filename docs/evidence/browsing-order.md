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
- **Each value matters:** 491 changes to the rules each change a session.
- **Refused:** the release review refuses 41 altered functions and 3 altered
  rules. The compiler refuses 2 altered rules on both engines.
- **Release checks:** 86 staging checks per engine and the ownership review pass.
- **Reviews:** `composed-review.mjs --browsing-order` finds that only the 15
  functions and the rules differ. Every previously reviewed callback is unchanged.
- **Chromium:** The two images agree for three overlapping navigation cases.
  Two cases show a stale result on both images.

## Overlapping navigation

The diagnostic loads the emitted navigation and renderer in Chromium. It
supplies the browser elements and binding stub, intercepts GraphQL in memory
and uses no account or external endpoint. Open A, then B, holding both
resolutions pending. These were the final states on both images.

| Response order | Address | Document shown | Proof URI |
| --- | --- | --- | --- |
| A then B | B | B | B |
| B then A | B | A | A |
| B then an error from A | B | A's error | B |

The earlier response can also enter the history while the second request
is still pending. A final screenshot alone misses that change.

### Latest navigation wins

Two optional builds address the race. The common assembly input stays
at e78f20a3. Each nonempty call to openBrowserUri creates a new object
on the function itself. A URI alone cannot distinguish the first and
last calls in A → B → A. The object stays out of serialized state.
The original reader checks identity before its synchronous commit and
before showing an error. The ordered reader checks each writing step
and skips stale local fallback. Outstanding reads can finish.

| Input | Option | Output | Bytes | Library and mixed callbacks |
| --- | --- | --- | ---: | ---: |
| e78f20a3 | --latest-navigation | 7e3d14de | 8,317,008 | 978 |
| aed2bfaa | --latest-order | 0f1db844 | 8,324,488 | 1,029 |

The kernels and edge translators match their respective parents. The
ordered reader adds one guarded show callback. The verifier binds each
new function body to its browsing model and rejects removing the guards.

Chromium ran A → B, A → A and A → B → A with an early response, a late
success, a late failure, a failure of the current request and an already
available final document. The test compares the address, document,
visible text, proof, pill, history and cursor before and after each stale
completion. All 15 cases changed state on each original. None changed
state on either successor. Separately, 2,000 single-operation sessions
per pair found no difference, including in the injected failure cases.
This covers the document reader. Other forms of navigation, such as
launching an app while a document is loading, were outside the test.

### Independent review of the navigation change

Both builds reproduced byte for byte with native and portable execution.
Chromium reproduced 15 stale updates on each parent and zero on either
successor. The review compared the kernel, worker and every controller
byte outside `openBrowserUri`. It checked that the source differs only
by the library reference and that the library differs only inside that
same function. Each new library matched its declared BLAKE3 digest.

The verifier recognizes just the two additional pinned builds. The
comparison checks owner, classification and function digest against each
parent. It now covers 348 individually reviewed sites on the original
reader and 359 on the ordered reader. Both have 109 worker sites. All callbacks inside the
changed handler remain in the application inventory. The ordinary
reader has two and the ordered reader has 14, including the new show
callback. The release verdict and the common assembly input are unchanged.

## Independent review of the 15 ordered browser functions

I reviewed the emitted functions on `aed2bfaa` and checked the same
five helpers on `0f1db844`. The verifier pins the two images and each
helper and nested callback to its owner. The [behavior checks](../../build/dispatch-model/tests/browsing-order-review.mjs)
use the emitted code and change only the in-memory inputs.

| Helper | Sites | What the check establishes |
|---|---:|---|
| `browseFlow` | 2 | The supplied sequence determines execution order. A pending step holds the next one. Both immediate and asynchronous failures stop the sequence. |
| `browseRecord` | 4 | The supplied fields select text, paths, flags and fallbacks. A false flag takes precedence over a later true flag. Direct reads preserve zero. |
| `browseSource` | 1 | The first matching row selects the path. Reversing the rows changes the result. The helper performs no fetch. |
| `browseMake`, `renderValNode` | 4 | The renderer uses the supplied tag, class, scheme, separator, fields and limits to make display nodes. The test substitutes the node and link ports. |

With these seven interpreter and four display callbacks and the
[worker review](worker-dispatch.md), 509 sites remain open on
`aed2bfaa` and 510 on `0f1db844`. The common `e78f20a3` image has 470. A count across different images includes changes to the number
of emitted functions. All three have 15 nonempty application groups.

The remaining ten functions contain decisions for the application models.
The next edits can be grouped by the decisions they share.

| Functions | Remaining decisions |
|---|---|
| `savePersonalPins`, `mergePersonalPrisms`, `syncPersonalPrismsIntoDrawer` | Which pins to persist, how to reconcile stored and current pins, and what to clear and refresh when membership is absent. |
| `normalizeTypedItem`, `extractStreamEntities`, `subscribeSource` | How to collect nested entries, choose a fallback for an unresolved source and replace prior subscriptions. |
| `renderBrowserSurface`, `openBrowserUri` | Which tab starts an app, when to read a local copy, and which navigation result can update the visible document. |
| `openPersonalAppStage`, `stepPersonalAppEvent` | When to clear the app after receipt failure, and how to commit a reset or advance state after an event. |

On the two navigation fixes, 8,000 paired sessions gave identical results.
Each of 491 independent rule mutations affected at least one session.
The tests grant no approval to the launch or receipt decisions.

## Replay from build/dispatch-model

```sh
node bootstrap/measured-operands.mjs --browsing-order
node tests/browsing.mjs 20000 --rules build/issuer-transport.json build/browsing-order.json
node tests/setup-refusals.mjs --browsing-order
node tests/setup-refusals.mjs --browsing-order --compiler
node tests/composed-review.mjs --browsing-order
node bootstrap/measured-operands.mjs --latest-navigation
node bootstrap/measured-operands.mjs --latest-order
node tests/browsing-overlap.mjs
node tests/navigation-review.mjs
node tests/browsing-order-review.mjs
node tests/browsing.mjs 8000 --rules build/latest-navigation.json build/latest-order.json
node tests/browsing.mjs 2000 build/issuer-transport.json build/latest-navigation.json
node tests/browsing.mjs 2000 build/browsing-order.json build/latest-order.json
```

`tests/browsing.mjs` takes a part such as `0/4`, so four runs can share the work.
