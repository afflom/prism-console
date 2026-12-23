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

## Hosted operator adapter

The [hosted verifier](../../build/dispatch-model/verifier/named-hosted.mjs) and [adapter](../../build/dispatch-model/tests/named-hosted.mjs) let a signed-in operator run the unmodified `exerciseLifecycle` and `checkNamedSession` against a verified `#35` installation without inserting a disposable identity via `previewPolicy` or hardcoding a subject.

- Validates the `#35` `verifyModeledInstallation` JSON (`origin`, `imageSha256`, `receiptSha256`, `ledger`) and refuses stable, HTTP, fixture, mismatched-receipt, or wrong-origin targets before opening the browser.
- Requires an existing, non-empty browser profile directory strictly outside the repository checkout (refuses missing, empty, in-tree, `..member`, and symlink-back paths).
- Checks `x-prism-ledger` and refuses redirects on every `/mcp` response across both the initial connect and reconnect, verifying the expected owner from `who_am_i`, the reviewed `expectedSource`, and an unused Testnet prefix.
- Forces a fresh document load on reconnect (`page.reload()` instead of hash-only `goto`), waits for IndexedDB custody restoration (`#noti-custody-text` reaching `Signed in as uor://...`) before issuing `net-refresh`, and opens `#workspace-editor` only when closed so an already-open editor is never toggled shut.
- Reconciles the complete 10-transition history order, selection indices `[0,0,1,1,2,0,0,0,2,2]`, 10 distinct redacted heads, 3 canonical artifact tuples (upgrade preserves kernel; parallel transition edit changes kernel; all 3 differ from `expectedSource`), and all 7 browser/MCP observations against history rows `[1,3,4,3,5,9,3]` (keeping all 3 Beta reads at the same head and every repeated selection byte-identical).
- Redacts tokens, draft keys, profile paths, full revision references, raw heads, and the owner URI (`ownerSha256`) while keeping both `checkNamedSession` records (`refused: 9`), `retiredStartRejected: true`, and `unchangedPeer: true`.

```sh
node tests/named-hosted.mjs --self-test
node tests/named-hosted.mjs \
  --origin https://isolated.example \
  --installation /path/to/verified-installation.json \
  --profile /path/to/existing-outside-profile \
  --expected-source blake3:<reviewed-source-sha> \
  --prefix <unused-prefix> \
  --out /path/outside/repo/named-hosted-report.json
```

`--self-test` verified 7 installation refusals, 6 profile path checks, 32 report and sequence contradiction refusals, envelope acceptance of the recorded `named-rehearsal.json`, a headless Chromium reconnect/custody/editor-state regression (`docLoads: 2`), and fail-closed refusals for wrong ledger, redirect, and mismatched owner. No hosted run has been performed yet; acceptance remains open pending the publisher Testnet installation.

The same self-test covers receipt-only, slot-only and packaged installations.
For a package it retains the slot, request and manifest digests in both
the redacted report and review summary. Keeping the ledger constant while
substituting or removing any pin fails review. Empty, zero and malformed
pins fail validation. The runner rejects workers.dev, trailing dots and
nondefault ports before reading the profile. The reconnect fixture starts
asynchronous custody restoration explicitly so the first Guest observation
is independent of Chromium startup time.

### Retained member across recovery and approval

The [redacted histories](retained-history.json) come from a fresh
disposable #35 signed recovery export on dd10b701. #10 enrolled the
member in Chromium. #46 approved that same member on the private socket.
Both lifecycle sessions restored that profile, including after restarting
the workspace. The run exited zero after retirement with ten transitions,
seven paired browser and MCP observations, 202 checked ledger responses,
zero mismatches and nine rejected controls in each session. The peer
remained unchanged and restarting the retired instance failed.

Use absolute dispatch-model directories for #35, #10 and #46, respectively.
Choose a new output path. The test generates fresh instance names and
writes only after the disposable service closes.

```sh
CHROMIUM=/usr/bin/chromium node tests/retained-lifecycle.mjs "$BRIDGE" "$ENROLLMENT" "$FOUNDING" build/retained-history.json
```

The loopback transport has its own report type and scope. It cannot
satisfy the hosted report verifier.
