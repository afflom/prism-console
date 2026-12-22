# Enrollment and persisted onboarding progress evidence (PR #10, J-30)

Work branch: `migration/enrollment`. Base revision: `f2e245c6d75dc984fed267ac427695a599b8059d`.
Fixture candidate: `build/dispatch-model/build/handoff-files-child.json`, SHA-256
`197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`.

Environment: Node.js 22.23.4, local Chromium (`/usr/bin/google-chrome`) and the isolated fixture
account ledger (fixture Rekor mock storage in `tests/fixtures.mjs`). **This is a fixture ledger and
local browser run, not a hosted publisher ledger.** No hosted account record, private key or bearer
token is recorded here; evidence lists only disposable fixture key fingerprints, step outcomes and
the duplicate-handle result.

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/handoff-files-child.json
node --max-old-space-size=1900 tests/enrollment-review.mjs
```

## Acceptance 1 — fresh enrollment and duplicate handle

Both native and portable engines register fresh accounts with their own Ed25519 keys on the fixture
ledger (`j30-api-native` key fingerprint `sha256:cb9b88a9cff3415530dfb5f70d9ef48ada52dae73c5d7cf6c446d0fc357b88f4`;
`j30-api-portable` `sha256:1613867be00ea0108b3a7102bd110c8ca2454aefd8c428c0686f1708a7a10d52`):

- `registerUserAccount` returns `enrolled: true`, `subject: uor://<handle>`, the submitted
  `publicKeyRaw`, a 80-hex `rekorUuid` and safe-integer `rekorLogIndex`.
- Initial progress is `{accountCreated: true, profileConfigured: false, identitiesLinked: false,
  assistantsConnected: false, verifiedSteps: 1, completedSteps: 1, totalSteps: 4,
  skippedSteps: [], state: IdentityBound}`.
- `checkHandleAvailability` on the enrolled handle returns `available: false`,
  `code: HANDLE_ALREADY_CLAIMED`, canonical URI `uor://<handle>`.
- A second key enrolling the same handle is refused twice (original + immediate retry):
  `HANDLE_ALREADY_CLAIMED`, no `registerUserAccount` data. The second bearer is not authenticated
  and `whoAmI` does not resolve to the handle. The first key remains authenticated with the original
  subject and `publicKeyRaw`; `userAccount` after both duplicate attempts and after retrying the
  original enrollment still returns the first binding.

## Acceptance 2 — durable progress and honest skips

- A fresh runtime/session reads `userAccount` with the first key and receives the exact persisted
  `onboardingProgress` from the ledger.
- Connecting an assistant alone: `assistantsConnected: true`, `activeAgentsCount: 1`, but
  `profileConfigured: false`, `identitiesLinked: false`, `verifiedSteps: 2`, `completedSteps: 2`,
  `state: IdentityBound` — **not** `WorkspaceReady`.
- Skipping the profile step: `skippedSteps: ["profile"]`, `profileConfigured: false`,
  `verifiedSteps: 2`, `completedSteps: 3` (skip counts toward completion without becoming verified).
- Skipping identities cumulatively: `skippedSteps: ["profile","identities"]`,
  `identitiesLinked: false`, `verifiedSteps: 2` (unchanged), `completedSteps: 4`,
  `state: WorkspaceReady`. The skipped steps remain distinct from verified steps in the durable
  readback and after a fresh session.

## Acceptance 3 — Finish click/keyboard and reload Home

Real local Chromium sessions on the served child bundle (isolated ledger):

| Mode | Fixture handle | Key fingerprint (disposable) | Enrollment | Finish | Reload Home |
|---|---|---|---|---|---|
| click | `j30-web-click-8c98` | `sha256:da3f75d81b8f6a0bb040ad29ca7147f67fefaa1030b317fbc32d4a106f3b619a` | click Create Account | click `#onb-finish-btn` | `Signed in as uor://j30-web-click-8c98`, pill `Setup 3/4` before and after reload |
| keyboard | `j30-web-keyboard-6ebc` | `sha256:9c2340b275088898871657c9eeed73e3d3f4ef65c88c0b224fd4f6be9dedad75` | Enter on Create Account | focus + Enter on `#onb-finish-btn` | `Signed in as uor://j30-web-keyboard-6ebc`, pill `Setup 3/4` before and after reload |

After reload, an authenticated `userAccount` readback recovered the same account handle and
persisted progress: `accountCreated: true`, `profileConfigured: false`, `identitiesLinked: false`,
`assistantsConnected: false`, `skippedSteps: ["profile","identities"]`, `verifiedSteps: 1`,
`completedSteps: 3`, `totalSteps: 4`. Zero page errors were observed.

Limits: fixture-ledger and local Chromium evidence only. Hosted publisher account-record durability
depends on #9 and the publisher-backed run in #35–#38.

## Runner for the hosted J-30 run

The hosted run has not happened. No authorized Testnet installation exists yet; it depends on the publisher bridge (#35). What is added here is the runner for that run, so it can start as soon as #35 confirms an installation.

[`tests/enrollment-hosted.mjs`](../../build/dispatch-model/tests/enrollment-hosted.mjs) drives J-30 over the network with no request interception:

```sh
cd build/dispatch-model
node tests/enrollment-hosted.mjs --origin https://<testnet origin> --installation <identity.json> --candidate <sha256> --write <report.json>
```

- `identity.json` is the installation identity from the verified receipt, in the shape #27, #34 and #35 agreed on: `kind` `publisher-testnet`, `publisher`, `installationSha256`, `ledgerSha256`. The operator supplies it; the runner does not take it from the worker.
- Every `/mcp` and `/graphql` response, from Node and from the page, must carry that ledger in `x-prism-ledger`. The run stops on the first one that does not.
- It enrolls two accounts with fresh random handles and disposable keys on that ledger: one through MCP and one through the onboarding page in Chromium.
- It records the duplicate-handle outcome (a second key, twice), verified and skipped steps, a readback in a separate session, and the same browser profile reopened in a new browser process.
- The report holds handles, key fingerprints, ledger positions and outcomes. Keys and bearers stay in the process, and `checkHostedReport` refuses a report that holds one.

`node tests/enrollment-hosted.mjs --self-test` runs the same journey against a local HTTP server that serves the contributor child `197b975a…82cd` on the fixture ledger, and replaces the worker before each readback. It passed here with Node 22.24.0 and Chromium 159.0.8154.112: 39 responses checked, 2 worker restarts, no page error. [Self-test record](enrollment-runner.json).

The self-test is a fixture run. Its report is scoped `fixture-self-test` and is refused as hosted evidence. Also refused: a fixture or missing installation identity, a missing candidate digest, a response from another ledger, a credential in the report and a single duplicate outcome.

Stated limits: the runner has not met a real installation. It assumes the installed worker sends `x-prism-ledger` and that the page is served from the origin given. The accounts it creates on the Testnet ledger stay there.
