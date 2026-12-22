# Frozen reviewer assembler

The independent reviewer uses the WASI Preview 1 build of wasm-tools 1.258.0. The compressed asset contains the unmodified upstream `wasm-tools.wasm`. Its uncompressed size is 16,110,868 bytes and its SHA-256 is `d026a5725b9ce99ac0c3a5540830f49ced20394d1972acc72f6c886472ca85e5`. The loader checks that digest before compiling the module. The upstream release archive SHA-256 is `7bf09edbc4427fa31842b8aae4384be64c128c2667f7a9b4421dc39bf3c247a0`. [Release archive](https://github.com/bytecodealliance/wasm-tools/releases/download/v1.258.0/wasm-tools-1.258.0-wasm32-wasip1.tar.gz)

To reproduce the compressed asset, extract `wasm-tools.wasm` from the verified archive and gzip its bytes at compression level 9 with a zero timestamp. The three license files accompany the upstream release.

The JavaScript modules in `browser-wasi-shim/` are the unmodified `dist/` modules used for WASI and memory-backed file descriptors from `@bjorn3/browser_wasi_shim` 0.4.2. The npm tarball integrity is `sha512-/iHkCVUG3VbcbmEHn5iIUpIrh7a7WPiwZ3sHy4HZKZzBdSadwdddYDZAII2zBvQYV0Lfi8naZngPCN7WPHI/hA==`. Its licenses are in the same directory. [Source package](https://www.npmjs.com/package/@bjorn3/browser_wasi_shim/v/0.4.2)

The verifier invokes only `parse -` and `print -` on in-memory standard streams. Each call creates a new WASI instance with an empty environment. The review package can omit the compressed assembler when the workspace has an immutable private copy.
