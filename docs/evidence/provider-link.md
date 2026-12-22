# Provider linking, unlink and fresh login evidence (PR #12, J-32)

Work branch: `migration/provider-link`. Base revision: `f2e245c6d75dc984fed267ac427695a599b8059d`.
Fixture candidate: `build/dispatch-model/build/handoff-files-child.json`, SHA-256
`197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`.

Environment: Node.js 22.23.4, local Chromium 159 persistent profile, isolated fixture account ledger
(fixture Rekor storage) and the Google tokeninfo fixture in `tests/fixtures.mjs`. **This is a fixture
provider run, not a real Google account or hosted publisher ledger.** Evidence records only redacted
subject/email digests and disposable fixture key fingerprints; no id_tokens, bearer tokens, raw
provider subjects or contact addresses are recorded.

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/handoff-files-child.json
node --max-old-space-size=1900 tests/provider-link-review.mjs
```

## Acceptance 1 — provider round trip, typed contact separation and separate session

Both native and portable engines exercise the fixture account ledger with disposable keys:

- A contact-only email entry (`verified: false`) is stored as a typed contact
  (`kind: contact`, no `subject`, email digest `sha256:a42394b3238c19af`) while progress keeps
  `{verifiedIdentitiesCount: 0, contactIdentitiesCount: 1, identitiesLinked: false}`.
- A verified Google provider proof (`issuer https://accounts.google.com`,
  `assurance openid.oidc-core-1.0:id_token`) binds subject digest `sha256:<redacted>` and email digest
  `sha256:562d7fc6e524dd4a`; linked identities become 1 verified + 1 contact and
  `identitiesLinked: true`.
- Fresh provider login via `who_am_i` with the provider bearer returns `authenticated: true`,
  `authMethod: oidc-federated`, `oidcIssuer: https://accounts.google.com` and the owner subject; the
  account's own Ed25519 key still authenticates independently.
- Local Chromium first session (fixture handle `p12-web-189d`): contact saved via the rendered account
  UI shows `Contact (unverified) ×`; a wrong-nonce token is refused and displays the nonce error
  without changing the account; the valid provider proof links `Verified ×`.
- Closing and relaunching the persistent browser profile (separate browser session; cleared
  localStorage) recovers the account and the verified provider binding from durable records through
  the rendered account view: 1 verified + 1 contact, subject digest
  `sha256:2d1cd797aba87e4c`, issuer `https://accounts.google.com`.

## Acceptance 2 — server and UI refusals

| Attempted input | Server result | Observed outcome |
|---|---|---|
| Unproved email claiming `verified: true` | `IDENTITY_PROOF_REQUIRED` | Preparation refused; contact remains unverified (`identitiesLinked: false`) |
| Mismatched subject (`different-subject` with owner's proof) | `IDENTITY_PROOF_REQUIRED` | Preparation refused; committed profile unchanged |
| Cancelled/unseeded provider proof | `IDENTITY_PROOF_REQUIRED` | Provider tokeninfo proof rejected; account unchanged |
| Replayed owner token for another account | `IDENTITY_PROOF_REQUIRED` (`id_token nonce is not bound to this Prism subject and key`) | Other account keeps zero linked identities |
| Conflicting account submitting owner's signed update envelope | HTTP 403, `-32003`, `UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: updateUserAccount statement subject/key mismatch` | Conflicting account unchanged; owner binding preserved |
| UI wrong-nonce token | UI displays nonce error | Zero verified identities committed |
| Provider consent cancellation (Chromium consent dialog) | Redirect `error=access_denied`, state matched, **no code issued** | Account and linked identities unchanged |

## Acceptance 3 — unlink and fresh provider login

- API unlink (`linkedIdentities` retains only the typed contact): progress returns to
  `{verifiedIdentitiesCount: 0, contactIdentitiesCount: 1, identitiesLinked: false}`; fresh provider
  `who_am_i` with the formerly valid token returns **HTTP 401** with
  `Google account link was revoked or is not verified`, while the owner's account key remains
  authenticated.
- Chromium unlink via the rendered `Verified ×` provider button removes the button, persists the
  contact-only list, and the fresh provider login returns **401** with the same revoked/not-verified
  message; the account's own custody key still authenticates.

Limits: tokeninfo and account ledger are isolated fixtures; a real external Google round trip and
hosted publisher binding remain deployment checks under #9 and #35–#38.
