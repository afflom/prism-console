# Reuse verified inputs while editing and recompute the complete release

Keep ordinary model editing responsive when only one service or view changes. Limit reuse to verified, unchanged dependencies.

## Acceptance scenarios

- Measure work for an unchanged preview and a single nested edit. Bind reuse to the model, compiler, dependency closure and workspace owner.
- Invalidate dependent results when a rule, kernel, model or authority changes. Reopen with another account and verify isolation.
- Perform a cold release build with preview reuse disabled and compare it with the reviewed output.

## Evidence for review

Record invalidation cases, before-and-after work counts and the full rebuild digest. This optimization can proceed independently of release preparation.

## Starting points

- [src/cache.rs](../../build/dispatch-model/src/cache.rs)
- [src/preview.js](../../build/dispatch-model/src/preview.js)
- [verifier/dependency-tree.mjs](../../build/dispatch-model/verifier/dependency-tree.mjs)
- [tests/preview.mjs](../../build/dispatch-model/tests/preview.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
