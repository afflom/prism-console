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
node tests/enrollment-hosted.mjs --origin https://<testnet origin> --installation <verified.json> --candidate <sha256> --write <report.json>
# Optional same-member handoff to #46: supply an existing empty directory outside this checkout.
node tests/enrollment-hosted.mjs --origin https://<testnet origin> --installation <verified.json> --candidate <sha256> --member-profile /path/outside/checkout/member-profile --write <report.json>
```

- Obtain `verified.json` from #35's `verifyModeledInstallation` using independently reviewed model, image, request and receipt pins. The hosted runner requires the resulting isolated HTTPS `origin`. The older `verifyInstallation` result lacks an authenticated origin. Keep it for historical replay. Never fill in a missing origin from the worker or the command line.
- The runner compares `--origin` with the verified origin before creating any account. The report must match that origin, the receipt digest and the ledger's installation digest.
- `--candidate` is the image the run intends to observe. The run starts only if it equals the verified `imageSha256`, before any account is created. The report check takes the verified result as a separate input and compares the report's candidate and ledger with it, so changing the candidate digest alone is refused.
- Every `/mcp` and `/graphql` response, from Node and from the page, must carry that ledger in `x-prism-ledger`. The run stops on the first one that does not.
- It enrolls three accounts with fresh random handles and disposable keys on that ledger: one through MCP and two through the onboarding page in Chromium, finished once with a click and once from the keyboard.
- It records the duplicate-handle outcome (a second key, twice), verified and skipped steps, distinct account key fingerprints, a readback in a separate session, and each browser profile reopened in a new browser process (`freshSessionReadback.browserProcess: "new"`). Default runs remain disposable: both temporary profiles are deleted at the end.
- With `--member-profile <empty directory>`, the click browser account uses that member-controlled profile instead. The directory must be empty, absolute and outside the checkout. The runner never deletes it, never exports its signing key, never sends the key to another process, and never records the path in the report. A second Node process reopens the retained profile over the same ledger, matches the original handle and key fingerprint, and records the redacted result in `browser[0].memberProfile` (`persisted: true`, `reopenedInNewProcess: true`, and `readback` with `handle`, `keyFingerprint`, `ledgerSha256`, `responsesChecked` and `responsesOffLedger`). The #46 publisher handoff verifier requires this retained-member record for the matching enrollment.
- The report holds handles, key fingerprints, ledger positions and outcomes. Keys and bearers stay in the process, and `checkHostedReport` refuses a report that holds one.

`node tests/enrollment-hosted.mjs --self-test` runs the default disposable journey against a local HTTP server that serves the contributor child `197b975a…82cd` on the fixture ledger, and replaces the worker before each readback. It passed here with Node.js 22.23.4 and Google Chrome 159.0.8154.107: 64 responses checked, 3 worker restarts, no page error. It then runs a second journey with a fresh empty profile outside the checkout, keeps that profile, and reopens it in a second process; the child readback checked 3 ledger responses, matched the original handle, key fingerprint and ledger, and refused both another account and a different ledger. [Self-test record](enrollment-runner.json) includes the retained-profile summary and 33 refused cases from the earlier run. The updated fixture run passed 41 refusal cases across six worker restarts. The eight additional checks cover the requested origin, missing or stable installation origins, and five changes to the report origin or receipt. No hosted observations were added.

The self-test is a fixture run. Its report is scoped `fixture-self-test` and is refused as hosted evidence. Also refused: another candidate in the report or in the request, another verified image, another ledger or receipt, a missing verified installation, a fixture or missing identity, a response from another ledger, a credential in the report, a single duplicate outcome, a run without the keyboard finish, a missing or reused account key fingerprint, an altered initial verified-step count, assistant-only identities marked linked, skipped steps counted as verified, altered browser verified-step count, a reused original browser process, and the seven altered retained-member handoff fields. A profile inside the checkout (including root-level and nested `..member` paths), a non-empty supplied profile, a reopened profile that restores another account or key, and a second-process readback from another ledger are refused.

`checkHostedReport` validates normalized progress flags and counts, distinct valid key fingerprints, the separate durable readback and the new-process browser readback. The stored report can be rechecked without a browser or network:

```sh
cd build/dispatch-model
node tests/enrollment-report-review.mjs
```

It accepts `docs/evidence/enrollment-runner.json` wrapped as the hosted control, accepts a matching optional retained-member handoff, and refuses 16 altered fields in memory (2 origin and receipt cases, 7 progress and fingerprint cases and 7 retained-member handoff cases).

Stated limits: the runner has not met a real installation. The review coordinator checked on the generated #35 translator with local bindings that the page is served from the same origin and that `/mcp` and `/graphql` send `x-prism-ledger`; that is local evidence too. The verified result here is a file the operator produces with #35's verifier, which is not on this branch. The accounts it creates on the Testnet ledger stay there.

### Rehearsing J-30 with the packaged worker

From #10's build/dispatch-model directory set `BRIDGE` to the absolute
model directory on [#35 at 5d4da40](https://github.com/afflom/prism-console/tree/5d4da40/build/dispatch-model)
and `JOURNEYS` to the equivalent directory on #27 at 922c8ab. Build
[the corrected manager and review package](https://github.com/afflom/prism-console/blob/5d4da40/docs/evidence/ownership-installation.md)
in the bridge checkout first. With `CHROMIUM` set to the executable, run

```sh
node tests/enrollment-slot.mjs "$BRIDGE"
node tests/enrollment-slot.mjs "$BRIDGE" "$JOURNEYS"
node tests/enrollment-report-review.mjs
```

The first command uses the corrected review package 31f2e087. The second
builds the 9657c765 browser image with a disposable issuer and the profile
visibility change. Its public key material varies per run, so request and
manifest digests also vary. The two tests use separate temporary SQLite
databases and member profiles. They create no hosted reports and remove
their fixture data on exit.

Each run checked duplicate registration and retry, connected an assistant,
then explicitly skipped profile and identity. On reopening, two steps were
verified and two skipped. The account kept its original key. Both Finish
paths passed. Each package reopened its database three times and Chromium
recovered the same member handle and key fingerprint in a second process.
No checked response came from a different ledger.

For hosted use, pass the private #35 verified output to the hosted command.
When the output carries package evidence, enrollment records the request,
manifest and slot digests together. Review checks all three against the
independently verified installation. Supplying a different package for
the same image and ledger fails. Earlier receipts without package data
still use the original comparison. A workers.dev subdomain would resolve
to stable in the translator, so the runner refuses it before registration.
Hosted persistence and steward approval remain separate observations.

### Member-side `#46` restart observation

[`tests/enrollment-hosted.mjs`](../../build/dispatch-model/tests/enrollment-hosted.mjs) now guards its entire CLI dispatch (`--member-reopen`, `--member-observe`, `--self-test`, and hosted mode) behind an `isMain` path check so importing it from `#46` never runs the CLI. `reopenMemberProfile` and the J-30 readback shape remain unchanged.

Two new exports support the member side of `#46`'s gateway restart without creating a new account or transferring the profile, bearer token, or signing key:

- `observeRetainedMemberSession({origin, profile, identity, expectedHandle, expectedKeyFingerprint, observeSession})`: opens the retained non-empty profile outside the checkout, verifies `x-prism-ledger` on every `/mcp` and `/graphql` response, executes both `execute_graphql` `{ userAccount }` and MCP `who_am_i` inside the holder process, and returns `{readback, session}` with the J-30 readback and redacted `#46` `observeMemberSession` result separated.
- `observeMemberAcrossRestart({..., restart})`: observes the same retained profile before and after the operator's restart callback and asserts consistent handle, key fingerprint, ledger, and GraphQL `member` role.

[`tests/enrollment-member-restart.mjs`](../../build/dispatch-model/tests/enrollment-member-restart.mjs) verifies the import guard (with `--self-test` in `process.argv`), `member → maintainer → member` MCP role transitions with GraphQL staying `member`, J-30 readback shape preservation, zero leakage of `Bearer `, `uor1.`, raw `publicKeyRaw`, or profile paths, and 9 refusal cases (wrong ledger, wrong handle, wrong key, key mismatch between `who_am_i` and GraphQL, GraphQL `role !== 'member'`, unauthenticated `who_am_i`, empty profile, in-checkout profile, and `..member` path). **Local fixture check only; no hosted installation was contacted.**

```sh
node tests/enrollment-member-restart.mjs
node tests/enrollment-hosted.mjs --self-test
```
