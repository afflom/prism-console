# Enrollment in the combined browser

The review image is `3eb80adff31555b29a5df2cbc29ee27355c1891fbd7d9abbf301c17a65ac7de1`.
It is 8,149,568 bytes. It combines the corrected stage transition, namespace
page, v7 agent sessions, journey readback and account setup. The drawer
policy is a separate variant. The worker is identical to the signing reader.

Use the signing reader fixture from [the earlier build](cutover-composition.md)
in build/dispatch-model. Start with only the input in build and keep the
three output names free. The tests compare exact pinned bundles.

```sh
node bootstrap/measured-operands.mjs --cutover
node bootstrap/measured-operands.mjs --setup-flows
node bootstrap/measured-operands.mjs --enrollment
node tests/enrollment-composition.mjs
node tests/readback-adapters.mjs --enrollment
node tests/stream-lineage.mjs reader-signing cutover setup-flows enrollment
node tests/account-setup.mjs 12000 --flows build/cutover.json build/enrollment.json
node tests/identity-exchange-review.mjs 6000 build/setup-flows.json --parent=build/reader-signing.json
node --expose-gc tests/setup-flows.mjs
node tests/stage.mjs --bundle build/enrollment.json
node tests/installed-intents.mjs --enrollment
node tests/personal-launch.mjs --enrollment
```

The comparison checks the complete source including both changed compiler
guards against the four-way parent. The fifteen setup functions must match
the separately measured setup image. The only new site approvals are the
five previously reviewed stage adapters, matched again by body and owner.
The comparison drops the changed deskRun function and sites belonging to
two replaced functions. The unchanged nested callbacks of deskRun are
still checked. Local review finds 663 reviewed sites and 145 open sites.

Both the isolated setup comparison and the combined comparison ran 12,000
simulated account sessions each. Outcomes matched in both runs. In each,
56 failures now report the receipt mismatch instead of a JavaScript error.
The fixture reads JSON model constants as data, so names in strings no
longer cause unrelated browser code to run. On the separate setup image,
6,000 identity responses were checked and 3,000 request sequences and reports
matched the signing reader. See [the setup review](setup-flows.md) for
the mutation limits.

Both engines checked 17 script chunks and 86 conditions on the combined
image. Digest and location changes to the 22 readback sites were rejected
in all 44 cases. The stream review checked eight sites, refused 16 changes
and kept six decisions open on each image.

A second assembly after integrating the drawer branch reproduced all
8,149,568 bytes. Isolated Chromium checked 163 listeners, 33 row controls,
95 omissions and 315 faults. All six launch routes preserved the prior
stage on an unavailable transition, then bound successfully and reset.
The browser also checked enrollment, stored keys, the first certificate,
pending tabs and late replies across a signer switch.

This evidence concerns isolated executions. The runtime declarations
remain unchanged. No hosted provider enrollment, signed release evidence,
live staging, signature or activation is claimed here.

### Independent isolated operator assembly

With the #27 review.test image in build/publisher-enrollment-review.json,
run `node tests/signing-assembly.mjs --enrollment`. The parent is
3eb80adf and the installed SHA-256 is
`f57cd66fc0484dbfad343d9dedc5bc23eb9d638223954d7cc6a046f123135403`.
Only the controller rule differs from the previous signing reader.
The verifier checks both the installed and restored form of that rule
and the full service order. It accepts only the two lineage edits
interleaved with the reviewed width edits. The independent kernel
`72ab560ee65dbe8b568191ade28d70aeda49b167278ea2a7645dc6cad4cf5ad2`
and 42 assets produced 8,157,747 bytes at
`d1e1245dde35046bf170a1e0af78044dbc5e704ee9f462554f5c3eb22967a451`.
The earlier test without the flag still reproduced 1b415fc5.
This assembly uses no SDK response as its expected bytes.

## Independent review of 18 setup callbacks

`tests/setup-adapters.mjs` independently exercises and binds 18 mechanical,
interpreter, DOM-projection and storage-forwarding callbacks shared identically
by `fe4c0693` (`--setup-flows`) and `3eb80adf` (`--enrollment`):

- `rebuildWorkspace`: `deskRun` (`7fca2e176109...`, exact diff from prior
  `80d384ca...` is dispatching `plan === setup ? setupStep : journeyStep`).
- `runCrossOsUserInteropCheck` (17 sites):
  - 8 one-line `deskRun` adapters (`runCrossOsUserInteropCheck`,
    `checkHandleLive`, `hydrateUserAccountFromRekor`, `enrollNewUserAccount`,
    `getOidcLinkNonce`, `commitAccountUpdate`, `linkOidcIdentity`,
    `toggleOnboardingSkip`).
  - `accountProgressReceipt` (`295d302f10e4...`).
  - `renderAccountProgress` (`091a1285e5ed...`) and its 4 inner DOM-projection
    callbacks (`b9d3e5667f42...`, `fe1644ea2849...`, `0c17c0946553...`,
    `04a3b3cfdd91...`).
  - 2 inner `setupValue` callbacks (`numbered` `cfc8c9df9f28...`, `pairs`
    `61a9e23247c1...`).
  - 1 inner `setupAct` callback (`putMeta` `3f71b65f2075...`).

Four policy-bearing sites remain open on both images: `setupValue`
(`4dec9f0a9936...`), `setupAct` (`d826d27492a6...`), and `setupAct`'s two
`gather` callbacks (`d8708215172f...`, `9717c1301c84...`).

All 36 digest and location controls per image (72 total) failed as expected.
With the prior stream-lineage review (`1a676a4`), this leaves 169 open on
`fe4c0693` and 681 reviewed / 127 open on `3eb80adf`. No image bytes changed.
