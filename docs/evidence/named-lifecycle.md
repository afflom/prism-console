# Named Testnet rehearsal

[Seven browser and MCP comparisons](named-rehearsal.json) ran against the contributor child with a disposable maintainer certificate and an isolated ledger. The publisher-backed run remains outstanding under #35.

| Name | Revision sequence | Startup |
| --- | --- | --- |
| trial-alpha | Original, upgraded title, original, stopped, retired | Active |
| trial-beta | Independent transition edit, same head throughout | OfflineReady |
| trial-replacement | Upgraded title from the retired instance | Active |

The driver checks the registry against an independent MCP call after every graphical command. It captures each compiled bundle, hashes the actual Wasm, workspace source and all 42 assets, and compares the bundle identity and kernel with both run results. The title upgrade changes the source and bundle while preserving the kernel. The transition edit changes the kernel too. Every run catches 52 planted graph defects. After the upgrade the browser clears session storage, reloads and reselects both names. Retirement disables the command menu. A direct run is refused, and a recorded restart is rejected without moving the terminal head.

After the contributor build, run from build/dispatch-model with locked dependencies.

```sh
CHROMIUM=/usr/bin/chromium node tests/named-rehearsal.mjs --testnet-console
```

The reusable exerciseLifecycle driver accepts a signed-in Playwright page, a function to reopen the editor, its action helper, an authenticated MCP caller, the source pin and a fresh prefix. It checks for existing names before writing. The fixture wrapper uses only local requests. A publisher run needs its own isolated endpoint and owner session.

The rerun uses #37's loopback worker and disk-backed SQLite ledger. The browser enrolls an ephemeral test identity before the first worker starts. All lifecycle requests use the worker over HTTP. After upgrade, the driver clears session storage, stops the process, reloads the same manager bytes into a new process and reopens the editor. The second process reads the existing directory and ledger from disk. Both sessions matched the MCP caller on all seven artifact checks. The temporary grant and ledger databases are removed when the run ends. Local SQLite emulates the publisher ledger and cannot establish a Foundation installation.

## Confirming the translator before the first save

The rehearsal now runs [#35's session check](https://github.com/afflom/prism-console/blob/b5efc8c/build/dispatch-model/verifier/publisher-session.mjs) before the first revision write and on reconnect. A registry read establishes the browser session. A separate MCP call then verifies the expected principal and owner. A compiler edit and private preview must agree on the full operation and checkpoint. The negative checks substitute a different principal, a different owner, an invalid compiler digest, the archived translator's draftId error, a different preview digest and missing edits. The verifier also refused a stale base shared by both calls with a recomputed digest, two identical but incorrect digests and a changed preview body with the original identifier. Only in-memory responses are changed.

The [two cold sessions](named-sessions.json) used the [#27 combined image](https://github.com/afflom/prism-console/blob/31e1afa/docs/evidence/browser-journeys.md#expanded-runtime-and-studio-correction) with the generated translator. Both reproduced the same checkpoint and rejected all nine faults. This separate run stopped before saving revisions. The seven complete lifecycle comparisons above apply to the contributor child. No publisher installation is asserted.

Copy combined-handoff.json to build/dispatch-model/build, then from build/dispatch-model run

```sh
CHROMIUM=/usr/bin/chromium node --max-old-space-size=1900 tests/named-rehearsal.mjs --combined --sessions-only
```
