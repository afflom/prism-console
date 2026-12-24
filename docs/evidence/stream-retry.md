# First subscriptions on an unissued key

[Kevin's independent replay](https://github.com/afflom/prism-console/pull/8#issuecomment-8011641985)
found two lost replies in the [previous image](stream-session.md).
The new browser checks the live stream ticket before changing custody on
a 401. Only that request can keep its unsigned retry when the key becomes
unissued. A first certificate can fill an empty subject under the same
credential and private key. Changing an established subject, changing keys
or locking still invalidates the request.

Both engines rebuilt 8,160,755 bytes with SHA-256
`941a2dc8b11a5e8cff0b975c8e8874f9543a62f184182e033ad31aaaf1809f5b`.
The worker is unchanged. The installed browser changes the browsing
rules, drawer, subscription and MCP transport. The retry hook is local.
The test compares the two POST bodies and checks the unsigned headers.

From build/dispatch-model after building stream-session, run

```sh
node bootstrap/measured-operands.mjs --stream-retry
node tests/stream-retry.mjs
node tests/stream-session.mjs --stream-retry
node tests/stream-schedules.mjs --stream-retry
node tests/drawer-policy.mjs --stream-retry
node tests/browsing.mjs 8000 build/stream-session.json build/stream-retry.json
node tests/installed-intents.mjs --stream-retry
node tests/stage.mjs --bundle build/stream-retry.json
```

The request test uses the installed GraphQL and MCP functions with a
simulated bearer, transport and drawer refresh. It reproduces both lost
replies on the parent. Both now succeed. The two policy changes are
tested independently. A stale signed rejection cannot alter the next
session, and stale unsigned replies are discarded.

All 1,536 schedules and the drawer suite passed. All 8,000 browser
comparisons matched. Chromium exercised 163 listeners and 33 row
controls. Each engine passed 86 staging checks. This leaves the runtime
declaration open. No new callback approvals are included here. The
storage scope of previously saved rows is separate.
