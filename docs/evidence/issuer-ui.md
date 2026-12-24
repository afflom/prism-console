# Issuer document, consent, dialog and redirect choices

`--issuer-ui` is an optional additive step on `shared-enrollment` (`5c182ab6`).
It moves the document, redirect, error, sign-in page, and consent dialog choices
from the five `ISSUER` UI functions into `runtime.issuer.ui`
([model](../../build/dispatch-model/models/issuer-ui.json)) under
`INVALID_ISSUER_POLICY`. The controller (`/manager-app.js`) is unchanged, and
all prior pinned images (`e78f20a3`, `61f5683c`, `d8319ec2`, `5c182ab6`) stay
intact.

| | |
|---|---|
| Parent | `5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2` |
| Image | `14b40ff41bcf5a710d8d19b878345eea071f8dde8af1b96bff3c4699cbd0b8df` |
| Bytes | 8,173,954 (+7,261 over `5c182ab6`; 214,653 free) |
| `uiRules` | `57b2f07a0efa69748058271a2529998ecf80a43e5665075c5b3b5440fcaa193b` |
| `uiCompiled` | `e73b102a73e3bf0e52feeeefc76d8d7df325760aa58b5a53f3eaa54f05cc0d6e` |
| `uiGuard` | `8b1028a388f99aa1effa19c313d81f8689c31a3a2a9013a9f1cf5f0c3f6d5800` |
| Run | `node bootstrap/measured-operands.mjs --issuer-ui` |

Changed worker functions (all left open for independent review, together with
`redirect`, the `browserConsent` submit handler, and `dispatch`):

- `issuerDocument`: `7e54dbc64e01fde6967add2884b5350925d59ae972c4aca0917866e84a98ec7c`
- `browserConsent`: `72b5e63d802e45cba700348e672816052784e72a150b989d79f174b2583aac63`
- `consentDocument`: `244d44fed2ea594a23cde7daf475bfd98618a25288476af769a9e7d13ec02c33`
- `runConsentDialog`: `490b58a8c0c4cf9085ea18820203a6c0fad59f68dee728e7c2aba6375f30ea4c`
- `renderConsent`: `b3a3e8d5ed3a6ffae555320ac2af8c15122309fa5182b06fc087e1ea47d5f8e8`

`issuerDocument` passes the configured `dataId` cleanly into the inline IIFE
(`browserConsent(id='policy')`, `runConsentDialog(id='model')`) with `<`
escaped as `\u003c`. `consentDocument` replaces the hard-coded challenge regex
with `spelledWith(s.challenge, p.code_challenge)`. All security checks
(`isTrusted`, expiry, `onupgradeneeded` abort, redirect URL userinfo/fragment
rejection) and all three prior reviewed anonymous callbacks inside
`browserConsent` and `runConsentDialog` remain unchanged.

## Checks

- Both native and portable engines emitted the identical `8,173,954`-byte image.
- `tests/issuer-ui.mjs`: exact source/worker diff, controller unchanged, 733
  of 734 prior reviews retained (`sign` inside `runConsentDialog` withdrawn
  because `'Ed25519'` moved to `ui.algorithm`; 82 open, 19 in `ISSUER`), 5
  tampered-helper refusals, and full default + substituted behavior tests
  across all 5 functions (including `spelledWith` challenge, silent redirect,
  `<` escaping, `isTrusted`, expiry, `onupgradeneeded` abort, and key
  deduplication).
- `tests/issuer-ui.mjs --compiler`: both engines rejected all 5 model mutations
  with `INVALID_ISSUER_POLICY`.
- `tests/stage.mjs --bundle build/issuer-ui.json`: native & portable both
  passed 17 chunks and 86 checks.

## Independent Chromium check on 14b40ff4

From build/dispatch-model with build/issuer-ui.json present, run

```sh
node tests/issuer-browser-review.mjs --issuer-ui
```

The emitted responses passed missing custody, duplicate key, denial and
approval with a disposable browser key. Chromium used the returned headers
and scripts. All network requests were intercepted. Six responses had
distinct script policies, four redirects reached the test client and two
identity requests matched the expected operation. Both approval signatures
verified. This checks local browser behavior only.

The installed model and forms agree at their pinned values. A separate
in-memory substitution exposed a gap in the two markup producers. Change
`signIn.keyField` to `signKey`, `consent.keyField` to `consentKey`,
`signIn.allowId` to `grant`, and the approve and deny values to
`yes` and `no` in the worker's ISSUER.ui object before rendering.
The emitted page data used those key-field settings, but the actual
select names were both `key`. The sign-in buttons still used `allow`,
`approve` and `deny`. A test DOM constructed directly from the new
settings misses this mismatch. Keep consentDocument and renderConsent
under review until their rendered controls follow the same contract as
the handlers. The pinned defaults remain functional.

## Control-attribute fix (`--issuer-forms`)

`--issuer-forms` (`bootstrap/issuer-forms.mjs`) resolves the `consentDocument`
and `renderConsent` control-attribute drift above on `shared-enrollment`
(`5c182ab6`) without modifying `14b40ff4` or `5f626c4c`. It renders
`name`, `id`, and button `value` attributes directly from `ISSUER.ui` via
`issuerText(...)`.

| | |
|---|---|
| Parent | `5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2` |
| Image | `5809fabde3394de4f1eaa6a8eddb9ace357ea14573a9497c2834bc5e96ceb3ae` |
| Bytes | 8,174,178 (+224 over `14b40ff4`; 214,429 free) |
| `consentDocument` | `1d15b164c9b1c8833e74490b0a5759b5adabb75bc1fab4810ab3169563df2b5a` |
| `renderConsent` | `ba6ee2a2685aecc60ecf659135aee03a44921cd8724e34ba5b624aa067fa9893` |
| Run | `node bootstrap/measured-operands.mjs --issuer-forms` |

`tests/issuer-forms.mjs` verifies both native and portable parity, 734 of 735
prior reviews retained (`sign` withdrawn, 81 open, 19 in `ISSUER`), 5 tampered
helper refusals, HTML attribute escaping (`"` and `<`), `--compiler` refusal
of all 5 `runtime.issuer.ui` mutations on both engines, and real Chromium clicks
under both the pinned defaults and the substituted `ca998cc` settings
(`signKey`, `consentKey`, `grant`, `yes`, `no`). All 8 UI callbacks remain open
for independent review.

## Independent check of the corrected controls

Both engines reproduced `5809fabd` and passed staging. The earlier
worker failed to render the renamed approval button. The corrected
worker passed both commands from build/dispatch-model.

```sh
node tests/issuer-browser-review.mjs --issuer-forms
node tests/issuer-browser-review.mjs --issuer-forms --renamed
```

The second run changed both key field names, the sign-in button ID
and the approval and denial values in memory. The names and values
included quotes, an ampersand and a less-than sign. The browser read
the expected attributes and returned the correct outcome for each
click. Both signatures verified using the disposable browser key.
All requests were intercepted. This does not establish live sign-in.

Five emitted functions and four nested callbacks now have independent
reviews on this image. The earlier signer digest stays withdrawn.
`tests/issuer-forms.mjs` refused 18 digest or location changes and
five changed helpers. It counted 743 reviewed and 72 open on this
component, including 10 open in ISSUER.
