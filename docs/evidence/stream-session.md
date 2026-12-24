# Stream responses across session changes

The stream-session image is
`1282595277ada29f54bfd3445895acff6c21f3088704b56f3f9d55f8b81a3e0c`
(8,159,521 bytes). Both native and portable assembly produced those bytes.
The [combined enrollment image](combined-enrollment.md) is its input.
It keeps that worker. The four stream
callbacks in [the original review](https://github.com/afflom/prism-console/pull/8#issuecomment-8011189154)
remain open for independent replay.

The browser checks the session, signer, credential and key before
applying a reply. Locking or changing the drawer owner invalidates an
outstanding request even if the same owner returns. An ordinary refresh
under the same identity leaves the request valid. A file response must
succeed before its JSON can replace a saved subscription. Its error text
comes from the file route in the browsing model.

## Reproduce

From build/dispatch-model with build/combined-enrollment.json present, run

```sh
node bootstrap/measured-operands.mjs --stream-session
node tests/stream-session.mjs
node tests/stream-schedules.mjs --stream-session
node tests/browsing.mjs 8000 build/combined-enrollment.json build/stream-session.json
node tests/installed-intents.mjs --stream-session
node tests/stage.mjs --bundle build/stream-session.json
```

The regression test executes both generated controllers against identical
controlled replies. The old controller saved, announced and rendered
all seven late responses. The new one discarded them on lock, subject
change, credential replacement, signing key replacement, loss of issuance,
lock and unlock, and a switch away and back. File responses with status
404 or 500 kept the previous entries and never decoded the error body.
A switch during a successful file read also dropped the result. The test
checks same-owner refresh and a successful retry by the replacement owner.

The 8,000 browsing sessions matched the parent. All 1,536 completion
schedules and retries passed. Eight altered rules
were detected. Isolated Chromium covered 163 listeners, 33 row controls,
95 omissions and 315 faults. Both engines checked 17 script chunks and
86 admission conditions.

## Independent drawer review

[Kevin’s review](https://github.com/afflom/prism-console/pull/8#issuecomment-8011527568)
covered 14 drawer functions on the combined enrollment parent. Twelve
still match their exact bodies and owners here. This fix rewrote
drawerRequest.enter and drawerRequest.session. Both remain unapproved
on this image. The whole comparison retains exactly 698 earlier approvals
with 116 open sites. The review rejected all 52 digest and location
changes across the two images.

With the earlier enrollment image also in build, run

```sh
node tests/drawer-sites.mjs
node tests/drawer-policy.mjs --combined-enrollment
node tests/drawer-policy.mjs --stream-session
```

## Scope

These checks protect pending requests. Already stored subscriptions
still use a browser-wide list. Scoping existing data, including the startup
read and unsubscribe path, is a separate concern. This review makes no
claim about live sign-in, signed staging or publisher acceptance.
