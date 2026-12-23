# Locking a personal display

Both installed lock listeners reach the same sessionLocked setter. Before
another action can yield, the setter writes the state and calls the display
helper. Locking invalidates pending drawer and namespace reads, removes
personal entries and clears the page status. System entries and saved
pins survive. Unlocking a previously locked display requests both views
again, even for the same key.

From `build/dispatch-model`, with browser-order.json built, run

```sh
node bootstrap/measured-operands.mjs --display-session
node --expose-gc tests/stage.mjs --bundle build/display-session.json
node tests/display-session.mjs
node tests/installed-intents.mjs --display-session
```

This separate 8,355,555-byte measurement has SHA-256
`1550aa33a687512589f4c3e5cf1600846d42d695957a93b08a03d13e09935754`.
It leaves [the combined capacity measurement](combined-browser.md) unchanged.
The comparison restores the former setter and reference list, checks the
whole prior service and rejects changed targets, reordered or skipped effects,
mismatched dispatchers and an inverted lock check. All 538 existing reviews
remain unchanged. Two new callbacks remain among the 345 open sites.

The isolated Chromium test holds requests across the first lock and
releases them before unlocking. It checks the drawer, dock, home, namespace
list, status, system entries and saved pins, then locks via the second
button. Identity and transport use fixtures. This test covers display
lifetime, not key custody or a live issuer.

For the separate replay on 72effce9, build with
`node bootstrap/measured-operands.mjs --combined-session`, then pass
`--combined-session` to both test scripts and use
`build/combined-session.json` for the stage test. SHA-256 is
`e0206a82b7f809977fc1f3cf8639db1452c6610932b61fb9f645386d618ab5ed`.
The 549 reviews on the combined browser carry over, with 338 open sites.
These two lock measurements exercise display clearing only. Changing
favorites while the personal list is hidden can overwrite the saved list
on both images. See [the independent reproduction](https://github.com/afflom/prism-console/pull/8#issuecomment-8005727538).

## Keeping pins across sessions

The next child of combined-session has SHA-256
`385361435b30b3d09daee9a49b2e72dd9997c4bc5cf26c33da9155746c5bbde1`,
8,000,203 bytes. From build/dispatch-model run

```sh
node tests/installed-intents.mjs --combined-session
node bootstrap/measured-operands.mjs --session-pins
node --expose-gc tests/stage.mjs --bundle build/session-pins.json
node tests/display-session.mjs --session-pins
node tests/installed-intents.mjs --session-pins
```

The first test reproduces the empty write on the parent. In the child
the active list is empty while locked. The drawer uses a key scoped by
certificate subject and checks the signer and credential before saving.
Only visible personal records can change their own pins. Missing apps
stay saved until they can be unpinned, including apps no longer listed.
A legacy list has no owner metadata. On first access only entries within
the authenticated namespace are copied to that subject. A per-namespace
marker prevents a second subject from inheriting the same entries.
Unmatched legacy entries are left intact. This separates accounts in the
application. Browser storage remains accessible to same-origin code.

The isolated Chromium fixture returns the same URI for two subjects,
including a failed first read on switch. It checks both lock buttons,
opening the drawer while locked, late responses, two toggles while locked,
switching back, explicit unpin, reload and repin. System apps have no
visible drawer pin button on this image. The test uses the installed
settings button and binds the actual drawer handler to a test system row.
It clicks the actual drawer button for a visible personal app. The driver,
worker and 549 prior reviews are unchanged. 339 callbacks remain open.
