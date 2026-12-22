# Generate browser interactions from editable Prism models

Move application choices out of the controller and nested event handlers. Start with how controls choose a form, action, route and postcondition.

## Acceptance scenarios

- Trace each remaining browser decision to an editable model or to a reviewed generic display or input operation.
- Edit an interaction in Prism. Rebuild the controller and prove the new behavior by keyboard and pointer after reload.
- Compare emitted HTML, CSS and controller bindings with an independent projection. Reject a missing target and a substituted callback.

## Evidence for review

Provide the before-and-after decision inventory, changed model, output digests and observed browser actions.

## Starting points

- [src/action-runtime.js](../../build/dispatch-model/src/action-runtime.js)
- [src/graph-editor.js](../../build/dispatch-model/src/graph-editor.js)
- [bootstrap/forms.mjs](../../build/dispatch-model/bootstrap/forms.mjs)
- [verifier/views.mjs](../../build/dispatch-model/verifier/views.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
