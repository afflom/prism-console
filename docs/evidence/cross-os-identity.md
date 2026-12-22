# Cross-OS identity evidence (PR #21)

Work branch: `migration/cross-os-identity`. Base revision: `21a861e` (main).

| | Bundle SHA-256 | Kernel SHA-256 |
|---|---|---|
| Before: contributor build `build/handoff-files-child.json` | `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd` | `e60b1251eb3fd632fb8f0bcc54691e4217d5228b8e94ba9f4c8d6f3cbc60896c` |
| After: `build/cross-os-identity.json` | `7eb77523e343c0eeb658d39b59f12b32dea9765b6a8c47951084ed7708abee04` | `2cff674af973991a3aa13d5b32f2aab71ed516469af2816bfec8535396bc4e55` |

Environment: Node.js 22.21.0, Windows, LF checkout, installed Chrome 159.0.8154.108 through
`CHROMIUM`. Fixture run: in-memory ledger, one disposable account key made in the browser, three
disposable identity authorities on loopback. No publisher endpoint was queried and no publisher
admission, signature or activation is claimed. The runs were made before the last merge of main;
that merge changed none of the files the helper or the test read.

No separate MCP tool; the MCP row is an MCP-authenticated client on the same route. The client
first answers `whoAmI` through `/mcp` with its bearer and then posts to
`/oauth/identity/projections` with the same bearer. A reviewer who expects a dedicated MCP tool
should treat this as open.

## What changed

`bootstrap/cross-os-identity.mjs` rebuilds the seed with two text changes and no new rule:

1. Route (`src/interop.js` holds the same text). Every answer carries `verdict`. A missing
   binding, a missing or unusable peer, unusable anchors, or an authority that cannot be reached
   gives 503 `PROJECTION_INCOMPLETE` with `verdict: "incomplete"` and the name of what is missing.
   An authority that answers with a wrong, expired, revoked or absent statement gives 403
   `PROJECTION_UNVERIFIED` with `verdict: "failed"`. Success gives 200 with `verdict: "verified"`.
2. Browser check. `runCrossOsUserInteropCheck` reports the same three verdicts. It takes
   `incomplete` and `failed` from the route and reports `verified` only when the route says so and
   its own recomputation of the principal and the four statements agrees.

Before the change an unreachable peer and a refuted peer gave the same answer, 403
`PROJECTION_UNVERIFIED`, and the browser reported only `samePrincipalInvariant: false` for both.

## Endpoint identities

Each authority is its own process with its own Ed25519 key and HTTP endpoint
(`tests/cross-os-identity-endpoint.mjs`). The route reaches them only through the publisher
binding; the caller chooses no peer, subject or anchor.

| Role | Identity | Endpoint | Process | Anchored public key | Requests served |
|---|---|---|---|---|---|
| namespace | `uor://uor/prisms/namespace-identity` | 127.0.0.1:59917 | 25236 | `4B8CuivXbcEKz09vmb-N4vPlp0Efomtbw83aYpxEH9U` | 39 |
| local | `uor://prism/prisms/user` | 127.0.0.1:59919 | 23404 | `l5Ajkhpe4dL0nm_dQRSrM2nufjfdgupqdzUF05QGFXk` | 31 |
| peer | `uor://test-peer/prisms/user` | 127.0.0.1:59918 | 33524 | `3R4-74I-jCy_Ksk5TCkxm6HmLKBZXG7R_nwE0I_XBgo` | 27 |

## Acceptance 1: both endpoints, bound to the namespace, authority checked

Scenario `both-endpoints-agree`, native engine (portable is the same apart from fresh nonces):
authority revision `c9f48a287f2e0325edd427033a5daa83d419a52f64eb71c1dc3eecd3d1d3ccfe`, shared by
all four statements; response digest `470f0eefc966…`.

| Step | Signed by | Statement digest | Signature under the anchored key |
|---|---|---|---|
| 0 | namespace | `5df5fb0776e0c68a…` | valid |
| 1 | local | `060741a7637d9f15…` | valid |
| 2 | peer | `2cc2d2711c5e7305…` | valid |
| 3 | namespace (recheck) | `32bcb9d69e376d4d…` | valid |

The test recomputes, outside the kernel: every statement names the namespace and the audience;
every statement and the receipt carry the holder digest of the client nonce, the server challenge,
the account subject and the account key; every signature verifies under that endpoint's anchored
key. Subject, account key and bearer are not written to the record; the test fails if they appear.

Authority checks, each with a failing row below: the namespace authority is asked again after both
projections and must give the same revision (`authority-revision-changed`); the anchored keys are
read again after the last statement (`authority-moved`); the account is read from the directory
before and after.

Not covered: the publisher's real endpoints. "Actual endpoints" here means separately started
fixture endpoints reached over HTTP.

## Acceptance 2 and 3: outcome matrix

Full records: [cross-os-identity.json](cross-os-identity.json) (after) and
[cross-os-identity-before.json](cross-os-identity-before.json) (before). Native and portable engines
agree in every row. "MCP client" is the route answer to the MCP-authenticated client.

| Scenario | Authority answers seen | Before: route / browser | After: MCP client | After: browser |
|---|---|---|---|---|
| unconfigured-binding | none asked | 503, no verdict / false | 503 incomplete, missing `binding` | incomplete |
| missing-peer | none asked | 503, no verdict / false | 503 incomplete, missing `peer` | incomplete |
| both-endpoints-agree | 200, 200, 200, 200 | 200, no verdict / true | 200 verified | verified |
| inconsistent-namespace | peer signs another namespace | 403 / false | 403 failed | failed |
| mismatched-key | peer binds another account key | 403 / false | 403 failed | failed |
| unanchored-signer | peer signs with a key that is not anchored | 403 / false | 403 failed | failed |
| expired | peer statement expired | 403 / false | 403 failed | failed |
| absent-record | peer answers 404, no record | 403 / false | 403 failed | failed |
| authority-revision-changed | namespace recheck gives another revision | 403 / false | 403 failed | failed |
| authority-moved | peer anchor replaced during the request | 403 / false | 403 failed | failed |
| revoked-after-success | success first, then peer answers `revoked` | 200 then 403 / false | 200 then 403 failed | failed |
| unavailable-peer | peer process stopped, connection refused | **403, same as a refuted peer** / false | 503 incomplete, missing `peer` | incomplete |

In no row other than `both-endpoints-agree` does the route return statements or the browser set
`samePrincipalInvariant` or `signedPeer`. The verifier counts 42 differences on the before record
and none on the after record. It also rejects 8 of 8 deliberately altered copies of the after record.

`tests/stage.mjs --bundle build/cross-os-identity.json`: Native 86 and Portable 86 checks pass.

## Open for the maintainer

- `tests/onboarding.mjs` (`verifyPeers`) expects the old answers: body exactly
  `{error:'PROJECTION_UNVERIFIED'}` and 403 for its `unavailable` fault. It runs on the publisher
  build and is unchanged here; it needs those two expectations updated when the publisher build
  takes this change.
- An authority that answers "no record" is reported as `failed`, not `incomplete`, because it
  answered. Say if `incomplete` is wanted there.

## Reproduce

From `build/dispatch-model`, with `CHROMIUM` set to a Chromium or Chrome executable:

```sh
node --max-old-space-size=1900 bootstrap/cross-os-identity.mjs
node tests/cross-os-identity.mjs --evidence ../../docs/evidence/cross-os-identity.json
node tests/cross-os-identity.mjs --bundle build/handoff-files-child.json --evidence ../../docs/evidence/cross-os-identity-before.json
node --expose-gc tests/stage.mjs --bundle build/cross-os-identity.json
```

The third command exits 1 by design: it records the differences on the unchanged build.
