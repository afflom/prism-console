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
