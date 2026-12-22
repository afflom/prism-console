# Publisher Directory & OAuth Grant Store Verification (`PR #9`)

This report documents verification of `PRISM_DIRECTORY` and `PRISM_OPENID`
across distinct cold workers (Native and Portable Wasm) sharing only the
transactional SQLite grant store (`tests/grant-store.mjs`). All tests ran in an
isolated fixture harness against `handoff-files-child.json`
(`197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`) with
disposable Ed25519/RS256 keys, Chromium consent dialog, and external `fetch`
disabled. No private directory contents or real credentials are included.

## Deployment Binding Identifiers (Redacted)

| Binding | Type / Publisher | Scope |
|---|---|---|
| `PRISM_DIRECTORY` | `prism.publisher.directory.v1` / `uor://uor.foundation` | Private certificate directory (2 active fixture entries, 0 persisted in bundle) |
| `PRISM_OPENID` | `uor://uor.foundation` (`https://prism.uor.foundation`) | `RS256` & `EdDSA` non-extractable keys, canonical HTTPS clients, transactional SQLite storage |

## Scenario 1 — Cross-Worker Directory & Binding Verification

Both cold Native and Portable Wasm worker instances produced identical results
with static `/proposals.json` poisoned and spoofed `PRISM_DIRECTORY` /
`PRISM_OPENID` HTTP headers sent on every request:

| Case | HTTP Status | `authenticated` | `isMaintainer` | `role` |
|---|---:|---|---|---|
| `missing` / `malformed` / `wrongPublisher` / `wrongIssuer` / `duplicate` | 503 | `null` | `null` | `null` |
| `unknown` / `revoked` | 200 | `false` | `false` | `anonymous` |
| `contributor` | 200 | `true` | `false` | `contributor` |
| `maintainer` / `maintainerJson` / `subjectMismatch` | 200 | `true` | `true` | `maintainer` |

- `/.well-known/openid-configuration` and `/.well-known/jwks.json` matched
  identically across Native and Portable workers (`2` issuer signing keys).
- `/proposals.json` returned `401` with `cache-control: no-store`.
- `validatePublisherBindings` accepted the valid environment and rejected all
  `9` invalid configurations (`DIRECTORY_BINDING_ABSENT`,
  `DIRECTORY_BINDING_MALFORMED_JSON`, `DIRECTORY_BINDING_INVALID_HEADER`,
  `DIRECTORY_BINDING_INVALID_CERTIFICATE`, `OPENID_BINDING_ABSENT`,
  `OPENID_PUBLISHER_MISMATCH`, `OPENID_STORAGE_UNAVAILABLE`,
  `OPENID_SIGNING_KEY_INVALID`, `OPENID_CLIENT_INVALID`).

## Scenario 2 — Consent, PKCE, Redemption, Refresh, Expiry & Revocation

### OpenID Connect (`RS256` and `EdDSA`, Chromium Consent)
- XSS payload in `state` stayed inert (`window.injected === undefined`); strict
  CSP (`frame-ancestors 'none'`) verified.
- Refused: `consent_cancel`, `wrong_verifier`, `bad_code_sig`, `bad_redirect`,
  `revoked_before_exchange`, `prompt=none` (`303 login_required`), and
  unconfigured `PRISM_OPENID` (`503 temporarily_unavailable`).
- Concurrent authorization-code redemption across two distinct workers (Native
  vs Portable) returned `[200, 400]` for both `RS256` and `EdDSA`.
- Replay on a third cold worker returned `400`.
- UserInfo succeeded on a cold worker with `access_token` (`200`), rejected
  `id_token` as bearer (`401`), and rejected after revocation (`401`).

### MCP OAuth 2.1 (`uor:read`, SQLite Transactional Grant Store)
- Consent HTML escaped untrusted `state` and enforced `frame-ancestors 'none'`.
- Expired (`iat - 86401`), future (`iat + 86400`), and `plain` PKCE requests
  returned `400`.
- Code redeemed on Worker 1 (Native) was rejected on replay at cold Worker 2
  (Portable, `400`).
- Real MCP `tools/call` (`who_am_i`) succeeded on cold Worker 2 (`200`,
  `authenticated: true`) and rejected wrong target `POST /graphql` (`403`).
- Concurrent refresh rotation across Worker 1 and Worker 2 returned `[200, 400]`.
- On cold Worker 3: old refresh token returned `400`, old access token returned
  `401`, rotated access token returned `200`, and revoking the actor in
  `PRISM_DIRECTORY` immediately caused `authenticated: false`.
- Raw SQLite inspection found `0` raw payloads, PKCE verifiers, access tokens,
  or refresh tokens persisted (digests and expiry times only).

## Scenario 3 — Binding Denials & Credential Exposure Scan

- Workspace rebuilds attempting to embed `PRIVATE_DIRECTORY` in models or use
  an unrecognized publisher failed closed with `PRIVATE_DIRECTORY_IN_BUILD`,
  `PRIVATE_DIRECTORY_IN_BUILD`, and `INVALID_DIRECTORY_POLICY`.
- `scanForCredentialExposure` scanned `42` bundle assets, `16` non-auth
  responses/logs, and `8` authenticated `whoAmI` responses: **`0` findings**.
  Negative self-checks confirmed detection of all `4` synthetic leak classes
  (`pem_private_key`, `refresh_token`, `client_secret_value`,
  `private_directory_in_public_model`).

## Reproduction

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/handoff-files-child.json
node --expose-gc --max-old-space-size=1900 tests/publisher-identity.mjs
```
