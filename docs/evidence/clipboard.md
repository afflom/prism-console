# Clipboard feedback and recovery

The reviewed successor is 8,360,196 bytes, SHA-256 `c664ff9913dea2244e160bc056a9ef9291b8287e3a792ff2cda92705decc604d`. It uses the pinned contributor seed and both handoff edit sets. The existing contributor image remains unchanged. Run these commands from `build/dispatch-model` after installing the locked dependencies. Set `CHROMIUM_PATH` to choose a local executable if Playwright has no installed browser.

```sh
node --max-old-space-size=1900 bootstrap/clipboard.mjs
node tests/clipboard.mjs
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/clipboard.json
```

## Control inventory

Each button dispatches the model's copy operation through the same clipboard service. Feedback has a separate live region next to the button. Copying the manifest leaves the source intact for subsequent copies.

| Button | Value checked |
| --- | --- |
| pdrawer-copy-id-btn | Guest identity in a fresh session |
| acct-copy-mcp-btn | Served MCP URL |
| onb-copy-mcp-btn | Served MCP URL |
| comp-copy-btn | Manifest preview with Unicode and HTML metacharacters |

## Chromium results

The test loads the emitted application in a fresh browser with requests intercepted by the local candidate. It brings the original buttons and their listeners into one visible test area to exercise mutually exclusive panels. Each of the four controls passed pointer, Enter and Space activation in all four conditions, for 48 checks.

| Condition | Observed feedback | Clipboard or recovery |
| --- | --- | --- |
| Allowed | Copied after completion | Browser readback matched the exact source |
| Pending | Copying | Prior clipboard unchanged until completion, then exact readback |
| Rejected | Write failed | Prior clipboard preserved, read-only fallback fully selected |
| API unavailable | Clipboard unavailable | Prior clipboard preserved, read-only fallback fully selected |

The allowed path uses the browser clipboard. Delays, permission failures and API absence are controlled at the browser boundary. A late rejection left a newer success intact. A delayed success did not erase a newer refusal. Changing the source during a pending operation discarded stale feedback. The application cannot cancel a write already accepted by the operating system.

The native and portable staging verifiers each passed 86 checks on these bytes. This successor still needs integration into the combined release candidate.
