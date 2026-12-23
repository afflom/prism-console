# The editor's forms, conflicts and signature check in the model

`--editor-choices` is an optional step on `--combined-enrollment`. It moves the
decisions that the [editor review](workspace-editor.md) kept open in the
`rebuildWorkspace` group (12 callbacks) into `runtime.workspaceEditor` and
`runtime.signingJourney`. `54f2c2b8` is not changed.

| | |
|---|---|
| Parent | `54f2c2b8855bf6203fab0281664bbe036e4db7411da5fc532ac6cda45ca9ce2a` |
| Image | `d803af5e11804726393ef1463409ee4a9adaf2016b87b354182b79014f9a5b7b` |
| Bytes | 8,173,973, which is 15,568 more. 214,634 are free |
| Run | `node bootstrap/measured-operands.mjs --editor-choices` |

## Where the decisions are now

| Review point | Now, in `models/editor-choices.json` |
|---|---|
| Order of compile feedback | `compile` flow |
| Which selector opens for a choice, and what it clears first | `select` flow |
| What each menu lists, how many may be picked, when the value is open | `selectRecord`, `selectInterface`, `selectInputs`, `selectContract`, `selectModel`, and the flows that follow a pick |
| Limits on picks, readiness, and later results that a rebind may not use | `fits`, `ready`, `later` |
| A late answer for a form that is no longer open | `look` flow |
| Which edits touch the same thing | `signing.callbacks.edited` |
| What the prepared statement is compared with, and the account check before it | `signing.callbacks.intended` |

Seven functions are gone: `selectService`, `selectRecord`, `selectInterface`,
`selectInputs`, `selectContract`, `selectModel` and `changeKey`. In the shared
interpreter only `deskValue` and `deskAct` changed. 28 of the callbacks inside
them are byte for byte those that were reviewed.

## Checks

- `tests/workspace-editor.mjs --editor-choices`: 8,000 random and 92 ordered
  sessions send, show and keep the same things. New ones let the answer for
  each kind of form arrive after the member chose another. In 368, a saved result
  that doesn't exist was asked for. Both builds stop there with an engine error,
  which names another field. Each of 1,819 rules and values decides something. A
  real preview checked 81 state and event pairs. See `editor-choices.json`.
- `tests/signing-journey.mjs --editor-choices`: 8,832 cases are the same, also in
  their words. 1,693 of 1,697 changed rules are noticed. The other four repeat
  another check, as before. New cases have edits that differ only in the Prism,
  the operation or the address. Run it as `--part=0/4` to `--part=3/4`.
- `tests/editor-choices.mjs`: only the listed functions and the two rule sets
  differ. Every flow, act and value is known and used, and every write is listed.
  692 of 704 approvals stay; the other 12 belong to functions that are gone. The
  review refuses the three functions when altered, and the compiler refuses other
  rules on both engines.
- Both engines built the same image and passed 17 script chunks and 86 checks.

## What is still open

105 callbacks, against 110 on the parent. Seven are in this group:
`compileLiveBundlesInPrism` (one line), `deskValue` with the two callbacks of
`matching`, and `deskAct` with the two that `authorize` takes. They read the
model and hand on what they get.

Someone other than the author has to review these. I didn't run Chromium, the
independent assembly or a live client on this image.
