# Workspace source

The editable model that the rest of Prism Console is generated from.

**Files.** Inside a bundle it is `/artifacts/prism-workspace-source.json`. It holds the build graph, the platform models, the output list and the runtime services. In the repository, [`models/`](../../build/dispatch-model/models/) holds two kinds of file:

- **Edit lists** are arrays of operations such as `setProjection` or `defineProjection`. [`first-build.mjs`](../../first-build.mjs) applies two of them, and one more if you name it on the command line.
- **Declarations** are read by an installer in [Bootstrap](bootstrap.md) or by a test. `intent-contracts.json` and `studio-types.json` are examples.

`models/workspace.json` is an earlier snapshot. The first build reads the source inside its pinned seed and never opens that file.

**Belongs elsewhere.** The list of operations an edit may use is part of the source, under `graph.contextSchema`, and carrying one out is the [compiler's](compiler.md) job. Needing a new operation is a compiler change.

**Check it.** Run the first build with your own edit list, as the [README](../../README.md#make-a-model-change) shows.
