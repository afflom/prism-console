# Typed operations through Studio edits and signing

The [run record](studio-types.json) holds the original and resulting operation arrays, the one-field diff, the type of every value in the edited operation, each refusal, and the signed statement comparison. The [browser record](studio-types-browser.json) holds the same edit made by pointer and keyboard in Chromium.

Scope: a local fixture. The test rebuilds the bundle from the contributor seed in memory. Requests run in the generated kernel in Node with a disposable Ed25519 key, a fixture publisher directory and a simulated ledger. The browser run served the rebuilt bundle to Chromium 159 and routed its requests to the same kernel. No hosted service was called. The contributor seed and its pinned build are unchanged.

## Reproduce

From the repository root with Node 22.21.0 or later:

```sh
cd build/dispatch-model
node --expose-gc --max-old-space-size=1900 tests/studio-types.mjs
node tests/studio-types-mutations.mjs
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/studio-types-bundle.json
CHROMIUM=/usr/bin/chromium node tests/studio-types-browser.mjs
```

The first two commands need no installed package. The first checks the seed digest, installs the change, rebuilds, and writes `build/studio-types-bundle.json` and `build/studio-types.json`. Set CHROMIUM to an installed browser, or omit it to use Playwright's own.

| Run | Result |
|---|---|
| `tests/studio-types.mjs` | 95 checks pass; bundle SHA-256 `0dee25f0382e40c0df42949c761bfd516285e18762b586efa47210c5fb6073d7`, 8,368,100 bytes |
| `tests/studio-types-mutations.mjs` | 18 of 18 altered controllers fail the test; the unaltered one passes |
| `tests/stage.mjs --bundle` | 86 native and 86 portable admission checks pass on the same bundle |
| `tests/studio-types-browser.mjs` | passes in Chromium 159.0.8154.108, no page errors |

## Changes under review

The [model](../../build/dispatch-model/models/studio-types.json) names the excluded field, the payload field, the label separator, the blocked names, the number syntax and the cases in which choosing an operation type replaces the list. The [installer](../../build/dispatch-model/bootstrap/studio-types.mjs) places the model under `configuration.studio` of the console model and replaces three sections of the controller with text from `src/`:

| Section | Source | Before | After |
|---|---|---|---|
| Field list of the Studio form | `src/studio-fields.js` | `prism` and the top level of `payload` only; a nested record was one text box; null became text; `Number()` accepted loose text | one field for every top-level field and every nested leaf, each with its JSON path; each keeps the type it holds; a missing required field is listed |
| Field write | `src/row-runtime.js` | stale check compared the operation name only; a refused keystroke left the partly typed value | compares the whole operation; writes by path; refuses a whole number that cannot be stored without rounding; a refused entry puts back the value the field was drawn with |
| Operation select | `src/action-runtime.js` | replaced the whole list with one template | adds the template; replaces only an empty list or one unedited template |

The rebuilt bundle is 8,972 bytes larger than the seed's build and 20,508 under the limit.

How the source reaches the bundle: `installStudioTypes` reads the seed's runtime library, and for each section cuts the text between two fixed markers out of the `src/` file and puts it in place of the same span in the library's controller parts. It then sets the library digest in the workspace source and calls the seed's own compiler (`rebuild_workspace`), which emits `/manager-app.js` and `/index.html`. The test never reads `src/`: it cuts the sections it runs out of the emitted `/manager-app.js`, runs that file whole in the stand-in page, and serves it to Chromium. The mutation check alters the emitted file. For example the line in `src/row-runtime.js` that puts back the drawn value after a refused entry occurs once in the emitted controller and not in the seed's; removing it there is mutation M18, which the test catches.

## Acceptance items

**1. Load a mixed batch and edit a nested value in the middle operation.** The batch has three operations. The middle one holds strings, a boolean, an integer, a fraction, an array, a null, and a record nested two levels with its own array. The form lists 17 fields for it. The test changes `limits › window › seconds` from 30 to 45. The diff between the original and resulting arrays is one row:

```json
{"path": [1, "payload", "limits", "window", "seconds"], "before": 30, "after": 45}
```

In the browser the same edit was made by clicking operation `#2`, clicking the field, selecting its text and typing 45; the diff is the same row. Eleven further edits, one per type and depth, each change one path and keep the type. A second and third field of the same render still write after the first edit.

**2. Round trip through preview, private save, reload and signing preparation.** The verifier compares operation order, the type of every value and all untouched fields at each stage:

| Stage | Source of the compared operations | Result |
|---|---|---|
| Preview | `evaluateGraphDelta` on the edited batch | admissible |
| Private save | `prism_workspace_draft` put, private, sealed with the draft key | stored, sealed, durable |
| Reload | `workspaceDrafts` with the draft key | equal to the edited batch; without the key the operations are not returned |
| Signing preparation | `prepareGraphDeltaStatement` on the reloaded batch | predicate operations equal the edited batch plus the kernel's Testnet signal |
| Signed statement | payload of the ledger entry after `submitGraphDelta` | equal to the prepared payload; candidate admitted |

In the browser, Evaluate (Enter on the button) reported the batch admissible, and Verify & Submit signed a statement whose operations equal the list on screen plus the Testnet signal. Per the ruling on this task, no new save feature was added: the private save is the existing draft path, called directly. The Studio page has no save control of its own.

**3. Reject invalid fields locally and at the server; invalidate an earlier preparation after an edit.**

Local: 31 entries are refused and leave the operation list unchanged. Booleans other than `true` or `false` (5), text that is not a JSON number (11), a whole number too large to store (1), text in a null field (4), a nested value of another type (4), broken JSON (1), a field rendered before the operation was changed, moved or emptied (3), and a list that no longer holds the operation (2). A batch that already holds an unsafe whole number stops every field edit, and blocked path names are refused. In the browser, `yes` in a boolean, `none` in a null field and `9007199254740993` in a number were each refused with the reason shown, and the list stayed equal to the resulting array.

Server: seven invalid batches are refused at preview and at preparation, and a correctly signed statement that carries an unknown operation is refused at submission. None wrote to the ledger.

| Case | Code at preview |
|---|---|
| unknown operation | `UNKNOWN_OPERATION_FORBIDDEN` |
| missing payload, empty payload, text for a record | `EMPTY_OR_INCOMPLETE_OPERATION_FORBIDDEN` |
| missing prism, operation is not a record | `UNKNOWN_TARGET_PRISM` |
| decision record with an invalid claim | `INVALID_STE100_LEXLEAN_ADR` |

Invalidation at the kernel: after the statement for the edited batch was prepared, the test changed the same value to 60. The earlier statement does not match the new batch, preparation of the new batch gives a different statement, and the earlier signature on the new statement is refused (`Bad DSSE sig`).

Invalidation in the controller, run whole in a stand-in page in Node and again in Chromium:

| Step | Observed |
|---|---|
| Edit the field after the review, before preparation (Node only) | `Graph review required.`; nothing prepared or submitted |
| Edit the field after preparation, before signing | `Graph changed. Review it again.`; nothing submitted, no ledger write |
| Verify & Submit with no edit in between | one submission; the signed statement's operations equal the list shown plus the Testnet signal |

## Where each item is checked

Scope of every row: local fixture, generated kernel run in Node, disposable Ed25519 key, fixture publisher directory, simulated ledger. Browser rows used the installed Chromium 159 with requests routed to that kernel.

| Item | Rows of the final runs |
|---|---|
| 1 | `tests/studio-types.mjs`: "Every top-level field and every nested leaf has its own field", "1. Load the mixed batch and change one nested value", "Each type keeps its type". Record: `original`, `result`, `diff`, `types`. Browser: steps 1 to 4, record `diff`. Mutations M10 to M12, M15. |
| 2 | `tests/studio-types.mjs`: "Preview", "Private save, then reload", "Signing preparation on the reloaded batch", "2. Sign and submit the prepared statement". Record: `stages`, `statement`, `candidate`. Browser: "Enter on Evaluate", final "click Verify & Submit", record `signedStatement`. |
| 3, local refusal | `tests/studio-types.mjs`: "3a. Local refusals", "A refused entry leaves no partly typed value", "A field rendered before a raw edit". Record: `localRefusals`. Browser: the three refused entries. Mutations M1 to M9, M18. |
| 3, server refusal | `tests/studio-types.mjs`: "3b. The server refuses invalid operations". Record: `serverRefusals`, `serverTypeCheck`. |
| 3, invalidation | `tests/studio-types.mjs`: "3c. A later edit", and the controller section's "edit after review" and "edit after preparation". Record: `invalidation`, `controller`. Browser: "click Verify & Submit, field edited after preparation". Mutations M16, M17. |

## Limits

The server checks that an operation is known and complete. It does not check the type of a field: a batch with `count` and `sampled` sent as text is admissible (recorded under `serverTypeCheck`). Type refusals are therefore local, until the schema carries field types.

The form writes on every keystroke. A refused entry puts back the value the field was drawn with, not the last accepted entry: after typing 45 and then an invalid text, the list holds 30 until a valid value is typed.

An edit made in the raw JSON box does not redraw the fields. A field drawn before that edit is refused; it is not refreshed.

The browser run used one desktop Chromium. It did not check layout, other browsers or assistive technology.
