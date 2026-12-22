# Bootstrap

Installs a change that the current compiler cannot make from a model edit. The aim is to need it less over time.

**Files.**

- **Seeds** are finished bundles in [`build/`](../../build/dispatch-model/build/). The first build starts from `handoff-files-seed.json` and refuses any other bytes.
- **Installers** are the scripts in [`bootstrap/`](../../build/dispatch-model/bootstrap/). The current ones check their parent's digest, change the source or the runtime library, and rebuild with the parent's compiler. `release-install.mjs` holds the shared steps.
- **Source fragments** come from `src/`. An installer reads the ones it names. The first build reads none of them.

**Worth knowing.** Several installers from merged tasks start from the same contributor seed and write their own bundle. Merging one does not change what the first build produces. Putting several into one bundle is separate work, and they share the free space described under [Compiler and kernel](compiler.md).

**Belongs elsewhere.** If a model edit can do it, use the [workspace source](workspace-source.md).

**Check it.** Rebuild twice and compare digests, then run `tests/stage.mjs --bundle` on the new bundle.
