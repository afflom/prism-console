# Preserve every typed operation through Studio edits and signing

Generate Studio fields from complete operation schemas. The audit found a field change could discard later operations and coerce values to text.

## Acceptance scenarios

- Load a mixed batch with nested records, booleans, numbers, arrays, nulls and strings. Edit a nested value in the middle operation.
- Round-trip through preview, private save, reload and signing preparation. Compare operation order, types and all untouched fields.
- Reject invalid fields locally and at the server. Invalidate any earlier preparation after a subsequent edit.

## Evidence for review

Include the original and resulting operation arrays, a one-field semantic diff and the signed statement comparison.

## Starting points

- [src/graph-editor.js](../../build/dispatch-model/src/graph-editor.js)
- [verifier/studio.mjs](../../build/dispatch-model/verifier/studio.mjs)
- [tests/studio.mjs](../../build/dispatch-model/tests/studio.mjs)
- [tests/graphical.mjs](../../build/dispatch-model/tests/graphical.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
