# Issuer spent-code redemption, token exchange and routing

`--issuer-exchange` is an optional additive step on `shared-enrollment`
(`5c182ab6`). It moves OIDC spent-code storage, token exchange, and identity
routing choices from `redeemIdentityCode`, `exchangeIdentityCode`, and
`identityRequest` into `runtime.issuer.exchange`
([model](../../build/dispatch-model/models/issuer-exchange.json)) under
`INVALID_ISSUER_POLICY`. The controller (`/manager-app.js`) is unchanged, and
it composes cleanly with `installGrantPolicy` and `installIssuerForms`.

| | |
|---|---|
| Parent | `5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2` |
| Image | `d3a4315b31726bc7f25004c184e579f9e9c7186ce929acf8788074e04c3b95ff` |
| Bytes | 8,171,160 (+4,467 over `5c182ab6`; 217,447 free) |
| `exchangeRules` | `7ba74dd54b55a9ae610c34fc197b2ecd3b87be017a44ad1270b41acaaf813703` |
| `exchangeGuard` | `cb0557d8ff1492bbe6a02bae1a439f71c600a493f2d3359d24f09d2b136242ac` |
| Run | `node bootstrap/measured-operands.mjs --issuer-exchange` |

Changed worker functions (all six target callbacks under `ISSUER` remain open
for independent review, with all 735 prior reviews retained and 0 withdrawn):

- `redeemIdentityCode`: `a738524637999e7370b744056e970504b109a31a219d0c891741034f683f8209`
- `exchangeIdentityCode`: `ffc1d58828f9b0bef336ed813b1551a6f4960d03e81d5107177f49b1d3957c8e`
- `identityRequest`: `827a6885d1dcef3050a4aa2d806127458e20e07549734c477b326e11e912e69b`

`exchangeIdentityCode` replaces both hardcoded regexes (`code_verifier` and
`jti`) with the existing `spelledWith(...)` helper and performs no runtime
`RegExp` construction.

## Checks

- Both native and portable engines emitted the identical `8,171,160`-byte image.
- `tests/issuer-exchange.mjs`: exact source/worker diff, controller unchanged,
  all 735 prior reviews retained (80 open, 18 in `ISSUER`), 3 tampered-helper
  refusals, and full renamed-`ISSUER.exchange` behavior tests across
  `redeemIdentityCode`, `exchangeIdentityCode`, and `identityRequest`.
- `tests/issuer-exchange.mjs --compiler`: both engines rejected all 5 mutations
  with `INVALID_ISSUER_POLICY`.
- `tests/stage.mjs --bundle build/issuer-exchange.json`: native & portable both
  passed 17 chunks and 86 checks.

## Independent verification of the emitted exchange

The earlier inventory above was measured before the independent review.
Both engines reproduced the pinned child from shared enrollment and passed
17 chunks and 86 staging checks each. After building these inputs, run

```sh
node tests/issuer-pages.mjs 4000 --issuer-exchange
node tests/issuer-exchange.mjs
```

The same 2,000 exchange and 2,000 routing sessions ran on the two emitted
workers. Responses and recorded exchange writes matched. There were
312 successful exchanges, 1,674 refusals and 14 simulated storage outages.
Independent verification using the disposable public keys checked 330
EdDSA and 294 RS256 signatures, including the ID and access token types
and audience bindings. All 93 repeated exchanges of a successful code
returned invalid_grant. The routing comparison included successful,
unauthorized, invalid, unsupported-method and unavailable responses.

The six approvals cover the three emitted functions and the nested
transaction and two error callbacks on this image. All earlier reviews
remain. Twelve digest or location substitutions and three changed
helpers failed. This component has 741 reviewed and 74 open sites, 12
of them in ISSUER. These checks do not establish live provider sign-in.

## Shared exchange and recovery

From c915ebac run the following local checks.

```sh
node bootstrap/measured-operands.mjs --shared-exchange
node tests/stage.mjs --bundle build/shared-exchange.json
node tests/issuer-exchange.mjs --shared-exchange
node tests/issuer-exchange.mjs --shared-exchange --compiler
node tests/issuer-pages.mjs 4000 --shared-exchange
node tests/issuer-browser-review.mjs --shared-exchange
node tests/issuer-browser-review.mjs --shared-exchange --renamed
node tests/recovery-browser.mjs --shared-exchange
```

Both engines emitted a33da371a5eedf90037141f81d626571573e488fa0d9d70fe9628ecce285f457
(8,209,405 bytes, 179,202 free). Each staged 17 chunks and passed 86 checks.
The controller remained identical. The issuer test rejected the stale parent
guard, 12 digest and position mutations, and three altered helpers. All six
reviewed exchange sites and the recovery renderer matched on this worker.
The initial count was 769 reviewed, 29 open, zero open in ISSUER.

All 4,000 paired sessions matched. Verification covered 330 EdDSA signatures
and 294 RS256 signatures. All 93 spent codes were refused on repeat.
Chromium verified both approval pages with default and renamed fields.
The recovery page retained the checked display, renderer and release model,
accepted a duplicate chunk before the head and stopped on a failed chunk.
All requests were intercepted. No live grants or submissions were made.
