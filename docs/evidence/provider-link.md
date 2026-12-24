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

## Scenario 2 ownership fix — two accounts linking the same provider subject

The contributor child `197b975a…82cd` accepts the same provider subject on a second account when
that account presents its own valid account-bound proof. [`bootstrap/provider-ownership.mjs`](../../build/dispatch-model/bootstrap/provider-ownership.mjs)
builds a derived image `build/provider-ownership.json` (8,368,571 bytes, 20,037 bytes below the
8 MiB limit, SHA-256 `b2e7824c1caac52c9620053e675fc0a023bfe4092ae2d6f6301b4c6fab6ce836`) without
changing the pinned contributor child. It extends the `response.links`, `response.identity`,
`response.accounts` and `response.account` model rules: after all tokeninfo proofs pass, the
pending provider subjects are checked in order through the existing `account.verifiedIdentity`
index, then the owner's handle index is resolved to its latest account record. If that latest
record still links the subject and is not the requesting account (`account.subject` differs from
the request `lookupUri`), the update is refused with `IDENTITY_PROOF_REQUIRED` before publishing;
if the owner unlinked it, the lookup has no live binding and linking proceeds. Lookup errors fail
closed; owner relinks and profile updates with a separate typed contact remain allowed.

[`tests/provider-link-ownership.mjs`](../../build/dispatch-model/tests/provider-link-ownership.mjs)
replays the two-account regression on both native and portable engines using isolated fixture
accounts and mock tokeninfo (not hosted evidence). The redacted result is
[`provider-link-ownership.json`](provider-link-ownership.json):

- **Baseline (contributor child):** native and portable both accept the second account's link of
  the same provider subject; both accounts retain one verified binding.
- **Fixed image:** account A links subject S and signs in; account B's own valid proof for S is
  refused with `IDENTITY_PROOF_REQUIRED`, writes no ledger entry, leaves B with zero verified
  identities while B's key still authenticates, and A still signs in as S. A can relink S and
  update its profile with a separate unverified contact; A unlinks S while retaining the typed
  contact (A's provider token returns **401**, A's key still works), after which B links S and
  signs in as S. A later provider token for S resolves to B, not A.
- **Multiple pending identities:** an update with two new verified identities checks both; a
  conflict on the second is refused atomically with no partial binding.

Reproduce from `build/dispatch-model`:

```sh
node --max-old-space-size=1900 bootstrap/provider-ownership.mjs
node --max-old-space-size=1900 tests/provider-link-ownership.mjs
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/provider-ownership.json
```

The derived image passes 86 native and 86 portable staged checks, builds deterministically to the
SHA above, and keeps the pinned contributor child `197b975a…82cd` unchanged (baseline
`first-build.mjs`). The existing fixture review also passes against the derived image, and
`tests/provider-link-hosted-review.mjs` continues to reject all 19 altered reports. This is an
isolated fixture run for scenario 2; the live-provider report below remains the hosted-provider
evidence for items 1 and 3 and predates this ownership fix. A #27 hosted receipt remains separate.

The fixture evidence above remains the regression and refusal basis. The live-provider J-32 run
for acceptance items 1 and 3 is recorded below.

### Fail-closed second-read and index fix

A review on `#31` found that when the Rekor index listed records for `accountAction: 6`, a failed,
malformed, empty, or incomplete second read (`response.account`, covering both the identity lookup
and the account lookup) fell through as "no account" and published the link. Similarly, a 200
non-array index body on `response.accounts` fell through the empty-index branch.

[`bootstrap/provider-ownership.mjs`](../../build/dispatch-model/bootstrap/provider-ownership.mjs)
now requires `type(ids) === 'array'` on `response.accounts` (preserving legitimate empty `[]`
index results) and requires `ok === 1`, `status === 200`, `type(items) === 'array'`,
`length(items) >= 1`, `type(account) === 'object'`, and non-empty `handle` and `subject` on
`response.account` before forwarding to `response.identity`, otherwise refusing with
`IDENTITY_PROOF_REQUIRED` (`Provider identity ownership lookup failed`).

The updated derived image `build/provider-ownership.json` is **8,370,093 bytes** (18,515 bytes
below the 8 MiB limit, SHA-256 `4fd27901693865b1c13164f3aa59a16f3a9304716369d3703fbdc8f67aa018df`)
built from the unchanged contributor child `197b975a…82cd`.

[`tests/provider-ownership-failclosed.mjs`](../../build/dispatch-model/tests/provider-ownership-failclosed.mjs)
exercises the fixed image on both native and portable engines with isolated fixtures and mock
tokeninfo, recording [`provider-ownership-failclosed.json`](provider-ownership-failclosed.json):

- Preserves the legitimate empty-index link, verified-owner renewal, and healthy-read conflict
  refusal (zero writes) on both engines.
- Refuses **20** second-read faults per engine (`http_500`, `http_503`, `network_error`,
  `malformed_json`, `non_array_json`, `empty_array`, `empty_entry`, `wrong_predicate`,
  `missing_handle`, `missing_subject` on both `identity` and `account` lookups) and **8** index
  faults per engine (`index_http_500`, `index_network_error`, `index_malformed_json`,
  `index_non_array` on both lookups), all with `IDENTITY_PROOF_REQUIRED` and **0** publish calls.
- Against the pre-fix `b2e7824c…e836` control image, `http_500`, `malformed_json`, `empty_array`,
  and `network_error` on both `identity` and `account` lookups (**8** cases per engine) all
  accepted and published once.

```sh
cd build/dispatch-model
node --max-old-space-size=1900 bootstrap/provider-ownership.mjs --bundle build/handoff-files-child.json --out build/provider-ownership.json
node --max-old-space-size=1900 tests/provider-ownership-failclosed.mjs \
  --base build/handoff-files-child.json \
  --fixed build/provider-ownership.json \
  --control /path/to/old-provider-ownership.json \
  --out ../../docs/evidence/provider-ownership-failclosed.json
node --max-old-space-size=1900 tests/provider-link-ownership.mjs
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/provider-ownership.json
```

The derived image passes 86 native and 86 portable staged checks and `tests/provider-link-ownership.mjs`
on both engines. Note that `tests/provider-link-ownership.mjs` retains its `--studio-private` pin
for the earlier `433e8309` image build (`6fc8df34…0bbe`); rebuilding the Studio image picks up
this fix. No hosted observation is claimed here.

## Live J-32 run and hosted runner

The live J-32 run was completed on 23 December 2026 UTC in an isolated local environment serving
the contributor child `197b975a…82cd` over HTTP, with an isolated in-memory account ledger and live
Google tokeninfo verification. The redacted report is [`provider-link-hosted.json`](provider-link-hosted.json).
[`tests/provider-link-hosted.mjs`](../../build/dispatch-model/tests/provider-link-hosted.mjs)
prepares and runs the J-32 journey with real Google id_tokens and live `tokeninfo` verification;
nothing in the runner seeds provider claims or mocks tokeninfo.

```sh
cd build/dispatch-model
node tests/provider-link-hosted.mjs --prepare /path/private/j32-state.json
# Use an existing supported Google OAuth client with registered origin/redirect rules to obtain
# two distinct real id_tokens for the same Google account with the openid email scope (iss, aud,
# sub, email, email_verified and exp claims); the first must carry the printed nonce.
# Keep both id_token files private (mode 0600).
node tests/provider-link-hosted.mjs --state /path/private/j32-state.json --local \
  --link-token /path/private/link.jwt --fresh-token /path/private/fresh.jwt \
  --write /path/private/j32-report.json
```

`--prepare` chooses a fresh handle and Ed25519 key and prints the account-bound nonce
(`sha256("uor.oidc-link.v1:<subject>:<publicKeyRaw>")`) and the client audiences accepted by the
assessed model. Use one prepared state per run; if a run stops after enrollment, prepare a fresh
handle and key. `--local` serves the contributor child `197b975a…82cd` over local HTTP on an
isolated in-memory ledger and sends provider verification to the live Google tokeninfo endpoint.
To run against an already served isolated environment instead, supply `--origin https://<origin>
--candidate <sha256> --ledger <sha256>` (or `--installation <verified.json>` from #35); every `/mcp`
response must carry the expected ledger header.

The run creates the fresh account, stores an unverified contact through the rendered account UI,
links the real provider proof through the account proof input, checks a successful provider login,
recovers the account and binding in a second clean browser, unlinks through the rendered UI, and
requires HTTP 401 with the link-revoked reason for both the original provider session and a fresh
sign-in in a third browser using a new provider proof. The owner key and typed contact must remain.
The report is redacted to issuer, candidate/ledger digests, subject/email fingerprints, opaque
session/attempt/proof fingerprints and outcomes only. It never records tokens, bearer credentials,
raw provider identifiers or email addresses; [`checkProviderLinkReport`](../../build/dispatch-model/verifier/provider-link.mjs)
rechecks that shape and the five events. The event fields follow the #27 provider-recovery record;
capturing a #27 receipt on one verified slot still requires that slot.

### Live J-32 result

- Two real Google id_tokens were obtained with a supported Google OAuth client using the
  authorization-code + PKCE flow and the account-bound nonce; the runtime called the live
  `https://oauth2.googleapis.com/tokeninfo` endpoint 4 times. No fixture tokeninfo or request
  interception participated.
- Issuer: `https://accounts.google.com`. Redacted fingerprints: owner
  `sha256:7f63ee8151dc4149`, provider subject `sha256:48c4494a6b38a608`, verified email
  `sha256:85154352a6764fab`, typed contact `sha256:ac4f3db1240398b8`.
- The account proof input linked the live proof while the typed contact remained separate:
  `verifiedIdentitiesBeforeUnlink: 1`, `contactIdentitiesBeforeUnlink: 1`,
  `identitiesLinkedBeforeUnlink: true`.
- A clean second browser process recovered the same verified identity and contact from durable
  records. Unlinking through the rendered `Verified ×` control left `verifiedIdentitiesAfterUnlink:
  0`, `contactIdentitiesAfterUnlink: 1`, `identitiesLinkedAfterUnlink: false`; owner custody remained
  authenticated.
- The existing provider session in the original browser returned HTTP 401 with
  `Google account link was revoked or is not verified`. A fresh provider sign-in in a third browser
  using a distinct proof (`0401ef5d7c67d11e…` versus initial `a269706c1a26afab…`) also returned HTTP
  401 with the same reason. `freshProviderProofDistinct: true`.
- All 33 `/mcp` responses carried the isolated ledger header (`responsesOffLedger: 0`). The five
  sealed events are in the report, and `checkProviderLinkReport` accepts it.

This is an isolated local environment, not a hosted publisher Testnet slot or a #27 verified-slot
receipt; the report scope is `isolated-local-live-provider`. No tokens, bearer credentials, raw
provider identifiers or email addresses are recorded.

The runner's own checks are exercised separately from live evidence:

```sh
node tests/provider-link-hosted-review.mjs
```

It accepts a synthetic in-memory report and refuses altered reports (token/email leaks, reused
proof/session/browser, changed statuses/reasons/ledger, missing event and missing live tokeninfo).
A hosted publisher binding is not required for #12's isolated environment, while #27 evidence on a
single verified slot still depends on #35.
