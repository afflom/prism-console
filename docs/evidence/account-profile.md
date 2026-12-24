# Account selection, profile and display rules

The [account profile model](../../build/dispatch-model/models/account-profile.json) now supplies the storage keys and preference fields used by profile persistence, the key selection order used by `loadExistingCustody`, the display strings used by avatars and the custody summary, and the four notification labels plus guest label previously held in the account labels map. Each value is read by a fixed emitted interpreter rather than by a copy of today's rules.

The [transform](../../build/dispatch-model/bootstrap/account-profile.mjs) is a separate exported source/library change (`installAccountProfile`) on the shared input `build/draft-signing.json` from `66341217` (SHA-256 `663412174e1e19c1db38825b7628ac9345ee9972c15fc28dc45998503ea5db73`, 8,353,263 bytes). It locates the controller segment from `const savePrefs=` through `async function buildBearer` by text, requires exactly one match in exactly one controller piece, and replaces it with the projection marker `@prism:accountProfile@`. The compiler projects one `accountProfilePorts` binding from the model, and the [verifier](../../build/dispatch-model/verifier/account-profile.mjs) checks the model, the binding and the emitted program bytes independently. The [adapters](../../build/dispatch-model/verifier/adapters.mjs), [runtime boundary](../../build/dispatch-model/verifier/runtime-boundary.mjs), [runtime interface](../../build/dispatch-model/verifier/runtime-interface.mjs) and [surface bindings](../../build/dispatch-model/verifier/surface-bindings.mjs) verifiers recognize the marker alongside the existing handoff marker.

The output [account-profile image](../../build/dispatch-model/tests/account-profile.mjs) is `32ea416e75320c6fed7fe4451a466c566cd7620b5bbeda86c49f49b935f11baa`, 8,373,204 bytes (delta 19,941). The model-derived range covers the six callbacks in the `ROLES` group: `savePrefs`, `saveProfileLocal`, `renderAvatarWidgets`, `syncQuickControls`, `renderCustodySummary` and `loadExistingCustody`. The emitted program is 7,347 bytes.

## Selection, persistence and authorization

The default selection order is `active`, `issued`, `certificate`, `first`. The test independently exercises each path:

- An `active-key-id` record matching a vault key restores that key and its saved issuance record; a matching anchor is restored only for that key.
- A missing preferred key falls through to the first issued key (or, under the edited `certificate-first` policy, the issuance certificate key) and then the first key. A vault with no key returns `null`.
- An unissued restored key keeps `custodyUnissued` set and leaves the issuance empty.
- A saved local profile is merged before selection and preferences are persisted under the model's key and field list.
- The authorization refresh still asks `{ whoAmI }` once for the chosen key. Only an authenticated response with a URI writes the vault issuance, current issuance and active-key records; the response claims and role are preserved. An unauthenticated response for an unissued key records the session refusal flag and does not invent a certificate.

## Editable decisions

Two fixed text operations are added to the graphical editor, MCP schema and edit decision model:

- `setAccountSelectionPolicy` selects `issued-first` (default) or `certificate-first`. Any other value is refused by the `UNSUPPORTED_EDIT` check; the model verifier also rejects an unknown policy or reordered order list.
- `setAccountGuestLabel` changes the guest display label. It uses the existing bounded text rules (non-empty, at most 96 UTF-8 bytes, no control characters or `<`) and the model verifier applies the same constraints.

The existing notification label operations (`setDndLabel`, `setStreamsLabel`, `setUpdatesLabel`, `setAssistantsLabel`) now target the same `configuration.accountProfile.editable` map, which also holds the guest and selection policy values. Their defaults and rendered button text are unchanged. Both new operations share the existing label dispatch map rather than adding compiler projection nodes; this is why the transform composes with the account-observation edit under the compiler's 1024-node expression budget without changing any expression limit.

The test applies the two new operations and one existing label operation on both native and portable engines. Both emitted identical edited bundles. The edited child selects the certificate key when the preferred key is missing, renders the new guest label, and changes the notification button label. The graphical editor preview in Chromium 159.0.8154.107 accepted each new operation through `#workspace-target` and `#workspace-value` and refused markup with `INVALID_EDIT_TEXT`. The browser observation is in [account-profile-review.json](account-profile-review.json). `tests/stage.mjs --bundle build/account-profile.json` passed 86 frame, statement and model checks on each engine.

## Callback accounting and negative controls

| Image | Model-target callbacks | Generic callbacks | Application totals | Model derived | `ROLES` library / mixed / model |
|---|---:|---:|---:|---:|---:|
| `66341217` parent | 663 | 166 | 829 | 130 | 18 / 0 / 0 |
| `32ea416e` image | 645 | 166 | 811 | 153 | 0 / 0 / 23 |
| edited child | 645 | 166 | 811 | 153 | 0 / 0 / 23 |

The `ROLES` application callback count drops by 18. Both edited and unedited images retain 22 model-target groups and 22 generic groups. **No group is marked accepted**; the account-profile callbacks remain subject to independent review.

[account-profile-review.json](account-profile-review.json) records 14 refused mutations: changed storage key, unknown policy, reordered policy, changed locked label, markup and empty labels, marker without a model, repeated marker, program pasted over the marker, changed program binding, controller not projecting the profile, marker moved outside the account segment, and altered served-page adapter or authorization write. The MCP checks additionally refused unknown policy, a wrong field, empty text, markup and overlong guest text. These are isolated model and browser checks; no provider, enrollment, hosted publisher or Testnet observation is claimed.

## Reproduction

From `build/dispatch-model`, with the shared `build/draft-signing.json` present:

```sh
node --max-old-space-size=2300 bootstrap/account-profile.mjs
node --max-old-space-size=2300 tests/account-profile.mjs
CHROMIUM=/usr/bin/google-chrome node --max-old-space-size=2200 tests/account-profile.mjs --browser
node --max-old-space-size=1600 tests/account-profile-review.mjs
```

For #8 composition, apply the #27 account-observation transform before transforms that splice controller pieces. The current handoff verifier expects its controller projection branch at the outer tail, so apply the handoff transform before `installAccountProfile` (or update that verifier when the integrator combines markers). A local two-pass check with account-observation, handoff review, Studio path compaction and account profile compiled and passed `runtimeReview` with 653 model-target and 166 generic callbacks. That composition check is not a replacement for the pinned #8 integration run.
