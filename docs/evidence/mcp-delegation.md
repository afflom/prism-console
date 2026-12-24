# Contributor agent delegation evidence (PR #13, J-33)

Candidate: `build/dispatch-model/build/handoff-files-child.json`, SHA-256
`197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`.

**This is a fixture run.** It uses isolated workers, disposable accounts and the
fixture ledger from `tests/fixtures.mjs`, on Node.js 22.24.0. The hosted service
at `https://prism.uor.foundation/mcp` was not contacted. The full redacted
results are in [mcp-delegation.json](mcp-delegation.json), which holds key
fingerprints and outcomes only.

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
node --max-old-space-size=1900 tests/mcp-delegation.mjs --print
```

## How the agent is kept separate

The contributor agent is a separate operating system process that uses
`@modelcontextprotocol/sdk` 1.32.2 over HTTP. It creates its own Ed25519 key and
sends out only the public half. The account process holds the human key and
approves account records with it. No request on the agent's channel contained the
human public key. The agent does receive the draft key for private drafts, which
encrypts content and signs nothing.

Every scenario ran on the native and the portable Wasm engine with the same
outcomes. A cold worker has a fresh module instance, so only the ledger and the
OAuth grant store carry over.

## 1. Discovery and derived identity

| Client | `who_am_i` | Tools listed |
|---|---|---:|
| No credential | not called | 29 |
| Agent key before delegation | anonymous, no resources | |
| Agent key after delegation | `<account>/agents/helper`, owner `<account>`, role `contributor`, resources `<account>/*` | 33 |
| Agent bearer claiming the account and the maintainer role | same agent identity as above | |
| Agent OAuth session (PKCE, `uor:read`) | same agent identity as above | |

Both listings match the published manifest. The OAuth session was refused an
edit with `403 insufficient_scope`.

## 2. Allowed edit and refusals

The agent saved a private draft in the account's workspace. The account read the
same model from the ledger through a cold worker. Each refusal below added zero
ledger entries.

| Agent request | Result |
|---|---|
| Read another account's workspace, list its drafts, write a draft there, prepare a commit there | `403` for all four |
| Sign and submit an account update that raises its own role to operator | `403` |
| Sign and submit an account update that adds a second agent | `403` |
| `prism_reconcile_patch` | `401` |

The other account still had zero drafts, and the first account's agent list was
unchanged.

## 3. Revocation

The account revoked the agent with its own signature. Afterwards `who_am_i`
returned an anonymous identity with no resources, and the read, workspace,
`prism_mutate` and edit calls returned `401`, in each of these cases:

- the session that was already open
- a new session on a cold worker
- a bearer signed before the revocation

The earlier OAuth access token was also anonymous and refused. The account then
edited the agent's draft and read its change back through a cold worker. It
reported zero active agents.

## Checks on this report

[`verifier/mcp-delegation.mjs`](../../build/dispatch-model/verifier/mcp-delegation.mjs)
states each required condition separately from the journey. It refused all 15
altered copies of the report, including a wider scope, a recorded write after a
refusal, and a session that survived revocation.

## Observations for later work

- `/oauth/token` still answers `200` to a refresh request from a revoked agent.
  The new session has no authority, as the results show. Refusing the refresh
  would end the grant sooner.
- `tools/list` returns the full catalogue to any request that carries a bearer,
  including an unknown or revoked one. Calls are still refused.

## Not covered

- The hosted 1.51.0 service and a publisher-backed ledger. The
  [network runner](#runner-for-the-hosted-run) repeats the journey there once
  #35 confirms an installation. No hosted run has happened.
- The onboarding page buttons. This run delegates and revokes through the same
  signed account records that the page submits.

## Runner for the hosted run

One command repeats the three scenarios against a Testnet installation:

```sh
cd build/dispatch-model
node tests/mcp-delegation-hosted.mjs --base-url https://<testnet origin> \
  --image build/publisher-testnet.json --request <publisher-installation-request.json> \
  --receipt <receipt.json> --receipt-digest <receipt.sha256> --ledger-digest <ledger.sha256> \
  --identities <identities.json> --write <report.json>
```

- The receipt fields, the request and the image are those of #35, "Checking a
  returned receipt". The operator supplies both digest files over a channel other
  than the worker. `verifier/publisher-ledger.mjs` is #35's file, unchanged.
- `identities.json` holds two unused test accounts, `account` and `unrelated`,
  each with a `handle` and an Ed25519 `privateKey` in JWK form. The run enrolls
  them on that ledger and they stay there. Keep this file outside the checkout.
- The run does not start if an input is missing, an input disagrees with the
  receipt, or the address is the public stable host.
- The first request is anonymous and read-only. Every response must carry the
  ledger in `x-prism-ledger`. After one that does not, nothing more is sent.
- The report holds handles, key fingerprints and outcomes. A report with a
  credential is refused.

`node --max-old-space-size=2500 tests/mcp-delegation-rehearsal.mjs` is a **local
rehearsal**. It runs that command in its own process against a local HTTP server
with the worker above, the fixture ledger and a simulated receipt. It passed on
the native and portable engines with 88 responses and six ledger writes each. It
also refused 23 runs and 10 altered reports.
[Rehearsal record](mcp-delegation-rehearsal.json).

Limits of a hosted run:

- Ledger entries cannot be counted from outside, so refusals record `null`. The
  account's agent list and the drafts of both accounts show that nothing changed.
- The runner cannot restart the installed worker or tell which engine it uses.
  It opens new MCP sessions, and drafts are read from the ledger listing.
- OAuth tokens on any host still name `https://prism.uor.foundation/mcp`. The
  worker refuses another audience. No request is sent to that address.

## Disposable browser and SDK on the reviewed issuer package

Build dd10b701 as described in #35 at 45417c9. From build/dispatch-model
on #27, set BRIDGE to the absolute #35 build/dispatch-model directory.

```sh
CHROMIUM=/usr/bin/chromium node tests/delegation-demand.mjs "$BRIDGE" "$ENROLLMENT"
node tests/mcp-delegation-rehearsal.mjs
```

The installation request supplies the client identifier, redirect, resource
and issuer. The command rejects changes to each under rehashed receipts.
The hosted command can omit --base-url for this request. An explicit
origin must match. Legacy requests without authorization are local only.

Two clean Chromium contexts inspected the same delegation before revoking
it. The independent SDK process used its own key, edited the owner's draft,
failed to edit an unrelated draft and lost access on reconnect after
revocation. The disposable run checked 92 ledger headers. Re-sealed receipts
with a different delegation or a missing denial failed review. The browser
reviewer still reports J-33 incomplete pending a publisher run.
No live identity or private session material is included here.

### Retained member on a recovered Testnet

Use #35 at b96f237 for BRIDGE and #10 at ef143cda for ENROLLMENT.
Both variables name absolute build/dispatch-model directories. The
disposable command above now enrolls through #10 and retains its click
profile. It runs the publisher input checks on the signed export, rejects
a substituted recovery report, then uses only the private loopback service.
The two Chromium processes reopened the same member key and the SDK
checked 92 ledger responses. The owner key stays in browser custody.

To run against a publisher installation, select the #35 active package
and reviewed origin model, its private export and the operator's
independently trusted Ed25519 public JWK. Use the #10 enrollment report
and retained click profile from this installation. Close other instances
of this profile. EVIDENCE must be a new private directory outside the
checkout. This journey registers a separate test identity and edits the
member's briefing draft. It requires an empty draft listing and no active
agents or earlier sample/helper aliases.

```sh
node tests/mcp-delegation-hosted.mjs --bridge "$BRIDGE" --enrollment "$ENROLLMENT" \
  --package "$PACKAGE" --model "$MODEL" --installation "$EXPORT/installation.json" \
  --authorization-key "$PUBLIC_JWK" --member-report "$ENROLLMENT_REPORT" \
  --member-profile "$PROFILE" --evidence "$EVIDENCE"
```

The command verifies the active package handoff and member report before
using the profile. The served account and key fingerprint must match on
both connections. The SDK process registers through the onboarding UI
using its public key, demonstrates authorized editing and cross-account
denial, then loses access after browser revocation, including on reconnect.
Standard output identifies the private review index. The optional --write
file contains account identifiers and must remain private.

### Owner after steward approval

With #35 fce3025 and #46 4e65b72, supply the latter build/dispatch-model
directory as FOUNDING. Run both variants with fresh workspaces.

```sh
node tests/delegation-demand.mjs "$BRIDGE" "$ENROLLMENT"
node tests/delegation-demand.mjs "$BRIDGE" "$ENROLLMENT" "$FOUNDING"
```

Both runs checked 93 ledger responses. The second applies a disposable
detached approval and restarts before delegation. On that path the
maintainer's post-revocation MCP response can omit isDelegatedAgent.
The reviewer checks the exact owner key and subject, a separate GraphQL
member read and authenticated MCP maintainer authority. Six changed
authority records were refused. An ordinary member must still return
false. Delegated identities, unrelated access and all revoked sessions
retain the original checks.

### Common-slot J-33 handoff on `inventory-browser.json` (`f2d080a8`)

`verifier/publisher-receipt.mjs` (`verifyReceipt`) accepts common-slot
packages that carry `oauthJwksSha256` (asserting a distinct non-zero
SHA-256, the existing `authorization`/`interop` constraints, and that the
raw bundle retains the `https://prism.uor.foundation` defaults while the
slot serves per-installation metadata dynamically), returning
`authorization` and `oauthJwksSha256`. Modeled requests without
`oauthJwksSha256` retain their exact original checks.

`tests/mcp-delegation-hosted.mjs` (`retainedConfiguration`) accepts an
optional `--oauth-keys` JWK set file and forwards it into `verifyHandoff`,
enforcing exact authorization binding mode matching in both directions.
Direct `Bearer uor1.` tokens in `tests/mcp-delegation-journey.mjs` and
`tests/mcp-delegation-client.mjs` bind `aud` to the installation `/mcp`
endpoint whenever the target origin is not `https://prism.uor.foundation`.

```sh
node tests/common-delegation-handoff.mjs "$BRIDGE"
```

Set `BRIDGE` to `#34`'s `build/dispatch-model` directory containing
`build/inventory-browser.json` (`f2d080a8`). Exercises `verifyReceipt`
(+9 negative controls), `retainedConfiguration` (`--oauth-keys`
missing/wrong/unrelated recovery controls), an unaudienced direct bearer
`401` control, and full `delegationJourney` (separate `--permission`
SDK child process, PKCE `uor:read`, draft readback across `slot.reopen`,
unrelated/admin refusals, and revocation + reconnect refusal) verified by
`reviewHostedDelegation`.
