# Ordered reader display review

The reader at 06bee54 has ten reusable presentation callbacks. Each
approval requires a listed complete image, the browser module, the
renderBrowserSurface group, a library callback, a unique matching digest
and the enclosing reader function. No URI, launch or event handler changes
classification. The outer reader chooses a tab and can launch an app.
The entries function chooses whether specs replace an empty item list.
Both remain open.

| Display operation | Sites |
| --- | ---: |
| Compare a saved address, map event names, remove the current address from links | 3 |
| Project hero fields and evaluate a configured display condition | 2 |
| Look up a collection field | 1 |
| Render field cards and filter skipped or empty values | 2 |
| Limit related links and dispatch sections in configured order | 2 |

From build/dispatch-model with the ten images listed in the test, run

```sh
CHROMIUM=/usr/bin/chromium node tests/reader-display.mjs
node tests/composed-review.mjs --browsing-order
node tests/composed-review.mjs --ordered-readback
node tests/drawer-order.mjs --browser-order
```

The Chromium replay uses the emitted reader with local DOM sinks. It varies
the section order, field paths, limits, saved state and conditions. It
checks zero and false values, nested fields, links, the selected collection
and two event names. Each image refused ten moved and ten altered callbacks.
The two composition tests checked 378 and 412 browser sites respectively
and 125 worker sites each. On 8360bb8d this leaves 343 unresolved callbacks
and 538 approved sites at 682c4b2 plus this review. No emitted bytes changed.
