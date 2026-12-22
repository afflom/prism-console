# Compiler and kernel

Reads the [workspace source](workspace-source.md) and generates the Wasm kernel, the browser and edge scripts, the manifests and the bundle that holds them.

**Services.** `compiler.*`, with `program.*`, `codec.*` and `app.*`. The compiler runs inside the kernel it generates.

**Files.** The compiler that runs is the one in the pinned seed. The Rust files in [`src/`](../../build/dispatch-model/src/) are the first implementation, and comments in several of them say that a generated service replaces the code. Changing one has no effect on the first build.

**Limits to know.** Bundles are kept under 8,388,608 bytes. The contributor build is 8,359,128 bytes, so 29,480 are free, and every component shares them.

**Belongs elsewhere.** What a rule says belongs in the source. How a changed compiler gets installed belongs in [Bootstrap](bootstrap.md).

**Check it.** [`verifier/`](../../build/dispatch-model/verifier/) rebuilds the output without the compiler's help. Start with `services.mjs`, `generation.mjs` and `emitted-boundary.mjs`.
