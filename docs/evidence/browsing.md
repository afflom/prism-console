# Home screen, explorer and browser come from the model

The three groups `renderHome`, `APP_STREAM_TYPES` and `renderBrowserSurface` decided in code what a person sees and
when an app may run. Their rules are now in [one model](../../build/dispatch-model/models/browsing.json), which the compiler
projects into the console.

| Image | SHA-256 | Left |
|---|---|---|
| Before, [`--combined-paths`](identity-exchange.md) | `352aa7f3…` | 41,051 |
| After, `--browsing` and `--browsing-paths` | `a31e6353…` | **32,855** |

The step costs 8,196 bytes. The two evidence documents need about 29,100, so about 3,700 are left.

Files: the functions `src/browsing-home.js`, `src/browsing-streams.js` and `src/browsing-reader.js`,
[the step](../../build/dispatch-model/bootstrap/browsing.mjs), [the check](../../build/dispatch-model/verifier/browsing.mjs) and
[the test](../../build/dispatch-model/tests/browsing.mjs).

## What moved

- **`views`**: 22 layouts with their texts, controls and row actions. `browseView` is the only function that
  builds them. A node is `"tag.class|text"`, and a button's id is its control line.
- **`steps`, `rules`**: the checks before an app is shown and before it counts as checked, who may see
  personal apps, and what counts as an application.
- **`foundation`, `fetched`, `scheme`, `queries`, `stores`, `draftHeader`**: which addresses are fetched and which are
  resolved, requests and stored names.
- **`reader`, `items`, `specs`, `lists`, `indexes`, `limits`**: which field gives a title or summary, and how much is shown.
- **`drawer`, `explorer`, `browser`, `media`, `texts`**: groups, search fields, tabs, starting points and messages.

The compiler refuses any other rule set.

## Proof

- **Same pages:** 20,000 random sessions over 20 operations are equal in the whole page, every request, stored
  value, message and state. Answers are missing, late or refused, and documents have odd shapes.
- **Every rule matters:** each of 367 changes to rules and values changes a session.
- **Refused:** each of the 37 functions and 2 rules, changed in the library and the served file together, and a
  changed rule by the compiler on both engines.
- **Release:** both engines reproduce the images. `a31e6353` passes 86 staging checks per engine and the ownership
  review. The 196 approved sites are unchanged.
- **Not run:** Chromium and a live Testnet.

One order changed: the digest of an app's page is computed before the other checks and not after them. The result is the same.

## A label to decide on

The media view says `Verified · …` for every item, also when nothing was verified. An entry without a digest
gets the text `blake3:verified-stream-entry` (`item.kappa`), and an entry's own digest is shown without a check. I kept this,
because the step changes no behavior. Both are now one value and one text in the model, so the fix is an edit.

## For the reviewer

The groups stay open until someone else reviews them. Still in code: the order of steps in `openBrowserUri` and
`openPersonalAppStage`, how nested values are drawn in `renderValNode`, and which function each operation calls.

## Run again

```sh
node bootstrap/measured-operands.mjs --browsing
node bootstrap/measured-operands.mjs --browsing-paths
node tests/browsing.mjs 20000
node tests/browsing.mjs 3600 --rules
node tests/setup-refusals.mjs --browsing
node tests/composed-review.mjs --browsing-paths
```

## Independent integration check

Rebuilt both browsing steps from 3ac7860 with the live graph generators
also present in the checkout. The browsing build starts at combined-setup.
It does not apply the live graph edits. Native and portable produced the
same 8,355,752 bytes on the second step. All 3,600 comparison sessions
matched, and all 367 changes affected the result. The ownership review
preserved 132 browser and 64 worker sites and rejected every moved site
and 38 release field changes.

Supply that browsing-paths.json to #27 at 484d879. From its
`build/dispatch-model` directory run

```sh
node --max-old-space-size=2560 tests/cross-os-identity.mjs --measurements \
  --personal --approval --bundle build/browsing-paths.json --evidence build/browsing-peer.json
```

All 12 identity scenarios matched on Chromium and both kernels. Chromium
used the native kernel for the private application, pinned drawer entry,
bound transition and signed approval. There were no page errors. The
active run passed 26 probes and 34 journeys. Revocation withdrew J-14
and J-13, leaving 25 probes and 32 journeys. Both runs rejected all 13
altered records. J-26 draft rebase, J-29 release and J-32 provider linking
were absent. The ledger was disposable and deployment was intercepted.

Keep the three groups open. This check confirms equivalent behavior.
Application decisions remain in the functions identified above, and the
media label still needs correction. The full inventory on this build
counts 594 application callbacks in 16 nonempty groups.

## Review of the seven shared readers on a31e6353

The independent [Chromium test](../../build/dispatch-model/tests/browsing-readers.mjs)
runs the emitted functions with a different layout, action vocabulary,
rule table and preference keys. The only page request is intercepted.
All 64 cases matched, including conditional elements and attributes,
literal markup in text, button bindings, missing values and empty step
rules. A denied preference write left the previous value intact.

From `build/dispatch-model` with the two images above and the combined
review inputs available, run

```sh
node tests/browsing-readers.mjs
node tests/composed-review.mjs --browsing-paths
```

| Reviewed owners | Category | Callbacks |
| --- | --- | ---: |
| browseText, browseNode, browseView | Display | 5 |
| browseIs, browseStep, browseFirst | Interpreter | 3 |
| browseStore | Storage | 1 |

The display count includes the two nested callbacks in browseView.
The review binds the complete image, group, owner, function name and
callback bytes. All nine digest changes and all nine relocations failed.
Across the image 141 browser and 64 worker sites passed relocation tests.
The 964 callbacks now comprise 585 application and 379 generic callbacks.
All 16 nonempty application groups remain open. In particular browseKey,
browseSigner, the media label, navigation and app launch decisions receive
no credit here. This review does not transfer to other images.

## Independent display review on 6d0bb02f

Run the following with [combined-live](compiler-parts.md) and the
browsing-paths build present in build/dispatch-model.

```sh
node tests/browsing-display.mjs
node tests/composed-review.mjs --combined-live
node tests/composed-review.mjs --browsing-paths
```

Chromium executed the nine emitted functions in isolation over 64 sessions.
The test replaces view construction with a recorder, varies the model's
labels and selectors, and checks the resulting calls and DOM. No page
request was made. Each enclosing function also matches its complete body
on a31e6353. Only 6d0bb02f receives this additional review.

| Display responsibility | Owners | Sites including nested functions |
|---|---|---:|
| Filter and group drawer entries, close the panel and restore focus | renderDrawer, closeDrawer | 6 |
| Choose list, empty state and visible items from the supplied fields and categories | renderExplorer | 7 |
| Pass media title to the browser and update the label with or without media support | syncMediaSession | 1 |
| Extract links using the supplied scheme and separator, render links and cards, maintain history | extractUorUris, mkUorBtn, browseVisit, browseLinks, browseCards | 6 |

The installation flag in the entry view is a display input. This test
grants no authority to launch or install an item. The stream classification
and fetch policy, personal app selection, signer and key choices, document
rendering, launch order and receipt checks remain under application review.

The combined review checks 180 browser and 72 worker sites and rejects
relocation of every one. All 20 newly reviewed sites also reject altered
bodies. The renderHome group has 23 application callbacks left and
APP_STREAM_TYPES has 20. The image has 541 application callbacks in 15
nonempty groups and 426 generic callbacks.

## Home, media and label review

The browser probe build b758f28b and its account display child 5a7c0e23
have identical functions and inputs for these displays. Chromium used the
controls from each build's HTML and the emitted view renderer. The test
records row bindings and the call to refresh account progress. It does
not run the bound actions.

| Display functions | Sites | What changed when the test varied inputs |
|---|---:|---|
| renderHome, renderDockPinned, mkDrawerCard | 10 | Greeting boundary, aggregate counts, exclusion lists, current dock route, card content, binding metadata and empty lists |
| browseSpecs | 6 | Ordered list selection, index names, prefixes and fallback |
| renderMediaStage | 3 | Media element, displayed proof fields, reported digest label and route |
| browseState | 2 | State label by exact index, with a string fallback for unknown indexes |

The media items use an inline data URL. No network request was made.
The altered model values exercise the readers in memory. They do not
establish authorization to edit the signed model. Account progress,
pin storage, content fetching, signer selection, app launch, receipt
validation and state transitions receive no credit from this review.

For both exact images the inventory now counts 463 generic and 512
remaining application callbacks. The combined review compares each
function to its earlier body, checks 220 browser sites and 70 worker
sites, and rejects changed display digests and moved sites. The earlier
515d805d build retains its original classifications.

Run from build/dispatch-model with the [browser probe](browser-probes.md)
and [account display](account-views.md) builds and their comparison parents.

```sh
node tests/browsing-views.mjs
node tests/composed-review.mjs --browser-probes
node tests/composed-review.mjs --combined-account-views
node tests/composed-review.mjs --combined-response
```
