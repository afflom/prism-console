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
  review. The 164 approved sites are unchanged.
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
