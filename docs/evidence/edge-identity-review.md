# Edge identity worker boundary review (`INTEROP` and `ISSUER`)

This reviews the 39 open callbacks of `INTEROP` (12) and `ISSUER` (27) on the
common input `e78f20a3` (worker `d57cb58f`). No image changes.

| | Callbacks |
| --- | ---: |
| Shared adapters, cleared (`8` `INTEROP`, `9` `ISSUER`) | 17 |
| Still decide something that no model holds (`4` `INTEROP`, `18` `ISSUER`) | 22 |
| Open target callbacks on `e78f20a3` (after `e319502`) | 466 → **449** |

Every cleared callback is bound to its exact SHA-256 digest and enclosing
top-level owner function in
[edge-identity.mjs](../../build/dispatch-model/verifier/edge-identity.mjs) and
enforced by `verifier/host-sites.mjs` and `tests/composed-review.mjs`.

## Shared adapters cleared (17)

| Group | Adapter | Owner | What it does | Inputs | Effects |
| --- | --- | --- | --- | --- | --- |
| `INTEROP` | `c` | `projectionActor` | JSON GraphQL `POST` forwarder to `runKernelRequest` | query, variables, auth header | delegates to `runKernelRequest` |
| `INTEROP` | `d` | `projectionRequest` | formats JSON `Response` from `INTEROP.exchange.answers` / `errors` | verdict key, extra fields | none |
| `INTEROP` | `u` | `projectionRequest` | Unix-seconds clock (`Math.floor(Date.now()/1000)`) | system clock | none |
| `INTEROP` | `A` | `projectionRequest` | delegates base64url byte-length check to reviewed `projectionBytes` | candidate value, `INTEROP.exchange.keyBytes` | none |
| `INTEROP` | `(anonymous)` | `projectionRequest` | reads `f[b].key` from peer anchor map | role name | none |
| `INTEROP` | `(anonymous)` | `projectionRequest` | zips statement field names with payload array items | field name, index | none |
| `INTEROP` | `(anonymous)` | `projectionRequest` | checks anchor key equality across the two reads | role name, index | none |
| `INTEROP` | `(anonymous)` | `projectionRequest` | strips internal `end` field to return `{payload, signature}` | verified statement | none |
| `ISSUER` | `(anonymous)` | `exchangeIdentityCode` | matches directory certificate by `publicKey.raw` | certificate list, decoded key | none |
| `ISSUER` | `(anonymous)` | `exchangeIdentityCode` | picks issuer signing key matching client `algorithm` | key list, client record | none |
| `ISSUER` | `(anonymous)` | `browserConsent` | deduplicates custody keys by `publicKeyRaw` | key list, item | none |
| `ISSUER` | `(anonymous)` | `identityRequest` | delegates client check to reviewed `issuerClient` | client list, `client_id` | none |
| `ISSUER` | `(anonymous)` | `identityRequest` | extracts `certificate` from issued-certificate record | directory row | none |
| `ISSUER` | `(anonymous)` | `identityRequest` | projects public `jwk` for JWKS response | issuer key object | none |
| `ISSUER` | `(anonymous)` | `runConsentDialog` | matches DOM event to model action row by `id` and `event` | action rows, DOM event | none |
| `ISSUER` | `(anonymous)` | `runConsentDialog` | deduplicates custody keys by `record.publicKeyRaw` | entries, key | none |
| `ISSUER` | `(anonymous)` | `openGrant` | checks forbidden client secret field membership in form set | `ISSUER.grants.clientSecrets`, field set | none |

## Hard-coded decisions left open (22)

| Group | Callback | Decides in code | Missing in the model |
| --- | --- | --- | --- |
| `INTEROP` | `projectionActor` | sequence of `whoAmI`, `userAccount`, `resolveResource` queries and revocation fallback | actor-check flow table |
| `INTEROP` | `projectionRequest` | request-size/header/body/anchor/Ed25519 verification order and response assembly | projection-exchange step table |
| `INTEROP` | `n` | maps missing-input error key to `d('missing', {missing})` | missing-field response template |
| `INTEROP` | `({end})=>a('lasting',…)` | chooses `H+1` lookahead when verifying remaining statement lifetime | lasting-check offset |
| `ISSUER` | `issuerDocument` | HTML/CSP nonce wrapper and script serialization | document template schema |
| `ISSUER` | `redeemIdentityCode` | `oidc-spent:` key prefix and transaction orchestration | spent-code storage spec |
| `ISSUER` | `(anonymous)` (in `redeemIdentityCode`) | `oidc-expiry:` index prefix, 12-digit padding, sweep order | expiry-index policy |
| `ISSUER` | `exchangeIdentityCode` | form/header/PKCE/Ed25519/claim-count checks and token issuance order | token-exchange flow spec |
| `ISSUER` | `q` | hard-coded `invalid_grant` failure mapping | error mapping |
| `ISSUER` | `browserConsent` | DOM selection, IndexedDB key load and option formatting | consent-page view model |
| `ISSUER` | `redirect` | `state`/`iss` query parameters and `location.replace` | redirect parameter policy |
| `ISSUER` | `(anonymous)` (in `browserConsent`) | `deny` branch, consent signing and error text | consent submit flow |
| `ISSUER` | `consentDocument` | authorize query checks and sign-in page assembly | authorize page flow |
| `ISSUER` | `identityRequest` | route dispatch, origin/publisher checks, JWKS merge | issuer route table |
| `ISSUER` | `n` (in `identityRequest`) | hard-coded `temporarily_unavailable` 503 response | unavailable error mapping |
| `ISSUER` | `runConsentDialog` | dialog DOM construction, countdown, IndexedDB scan | grant dialog view model |
| `ISSUER` | `dispatch` | `busy`/trust gating, action execution and redirect | dialog dispatch flow |
| `ISSUER` | `renderConsent` | redirect URL rejection rules and consent HTML assembly | consent render policy |
| `ISSUER` | `transactGrant` | publisher/storage checks and key prefixing | grant storage spec |
| `ISSUER` | `(anonymous)` (in `transactGrant`) | conditional put/delete transaction semantics | grant commit policy |
| `ISSUER` | `openGrant` | bearer `uor1.`/PKCE parsing, refresh-token rotation and scope checks | grant verification flow |
| `ISSUER` | `denied` | hard-coded `invalid_token` 401 response | denied error mapping |

## Reproduce

From `build/dispatch-model` with `build/issuer-transport.json` (`e78f20a3`)
extracted:

```sh
node tests/edge-identity-review.mjs
node tests/worker-dispatch-review.mjs --refusals
node tests/interaction-dispatch.mjs
node ../../.github/acceptance.test.mjs
```
