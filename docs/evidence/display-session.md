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
