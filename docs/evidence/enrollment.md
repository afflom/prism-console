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
