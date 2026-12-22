# J-28 personal App Stage

[Chromium observations](personal-launch.json) cover a disposable owner, private model publication and fixture ledger. The test pins the published app from the drawer, confirms both shortcuts, clears session storage and reopens the account from browser custody. The worker script route is disabled for this isolated test. The same 442-byte application runs on all six surfaces.

| Entry point | Valid launch | Altered body, target, model digest, type or module |
| --- | --- | --- |
| Dock | Unbound → Bound | 5 refusals |
| Home | Unbound → Bound | 5 refusals |
| Drawer | Unbound → Bound | 5 refusals |
| Personal SCM | Unbound → Bound | 5 refusals |
| Reader | Unbound → Bound | 5 refusals |
| App tab | Unbound → Bound | 5 refusals |

The launcher resolves the private model again and hashes its canonical definition. It compares the target, content type, model digest, output digest, byte count and emission tag of the media and compiled Wasm before requesting execution. It checks the Wasm SHA-256 and rejects guest imports. The guest has no imports and the HTML frame has an empty sandbox attribute. The local module's transition must match the authenticated sandbox result before the display updates.

Each negative trial changes one response field or substitutes module bytes. Each waits for an explicit App Stage error and checks that there is no frame and no increase in prism_run_app calls. Native and portable staging each passed 86 checks.

Run in build/dispatch-model with the locked dependencies installed.

```sh
node bootstrap/personal-launch.mjs
CHROMIUM=/usr/bin/chromium node tests/personal-launch.mjs
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/personal-launch.json
```
