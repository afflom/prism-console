# Freeze and independently verify the evaluator, assembler and host interface

Define the smallest versioned runtime that can rebuild Prism. The latest installation reports 31 imports and 18 exports. Recount them on the revision under review.

## Acceptance scenarios

- Classify each inherited function and nested callback, including those reached by compiler.programStep, compiler.emitAction and compiler.publish. Identify the application decisions to move into models.
- Specify the interpreter, byte writer, memory layout, imports, exports and allowed driver effects. Record exactly which implementations the publisher accepts under ADR 0057.
- Have a separate reviewer reproduce the kernel and component and detect a changed import, layout or assembler binary.

## Evidence for review

Publish the versioned interface, inventory of remaining decisions, independent comparison and negative results.

## Starting points

- [verifier/runtime-boundary.mjs](../../build/dispatch-model/verifier/runtime-boundary.mjs)
- [verifier/kernel.mjs](../../build/dispatch-model/verifier/kernel.mjs)
- [verifier/portable-assembler.mjs](../../build/dispatch-model/verifier/portable-assembler.mjs)
- [bootstrap/evaluator-model.mjs](../../build/dispatch-model/bootstrap/evaluator-model.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
