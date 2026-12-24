# Shared editor composition

Build from proposal-editor 307a71f2 with Node and the pinned toolchain.

```sh
node bootstrap/measured-operands.mjs --shared-editor
node tests/stage.mjs --bundle build/shared-editor.json
node tests/shared-editor.mjs
for test in release-artifact-review operation-wire-review stream-triples editor-adapter-browser editor-sites readback-ports
do
  node "tests/$test.mjs" --shared-editor
done
node tests/release-artifact-review.mjs --shared-editor --rename
```

Both engines emitted 816ccf387bfea67d401fbf70f50d7b0c53b572f754c504f04a2535e19e5a4487
(8,194,259 bytes, 194,348 free). Both passed 86 staging checks.
Five callbacks changed. The two stream bindings and readbackIs retain independent reviews.
The two nested artifact digests remain open pending review. The first run counted 752
reviewed and 46 open. This is an intermediate build.

The renamed staged artifact property survived all three graph paths at three parent versions.
Four signing inputs matched and 44 changes were refused before signing.
The stream test reproduced six parent losses and checked 36 retries and 12 issuance and lock
orders. Chromium checked selection, refresh, compilation, proof ordering and refusals offline.
The editor rejected 14 site substitutions. Readback checked 16 ports, 60 dispatches and
four substitutions. On the separate readback-context parent both engines also rejected
all four context compiler mutations.

## Corrected issuer forms

```sh
node bootstrap/measured-operands.mjs --shared-forms
node tests/stage.mjs --bundle build/shared-forms.json
node tests/issuer-forms.mjs --shared-forms
node tests/issuer-forms.mjs --shared-forms --compiler
node tests/issuer-browser-review.mjs --shared-forms
node tests/issuer-browser-review.mjs --shared-forms --renamed
```

Both engines emitted 77801a811bd2da72f6d26a91eca121cd33f9136eeb166dae05c98c5cef7dbbd8
(8,201,744 bytes, 186,863 free). Both passed 86 staging checks. The controller is
unchanged. The worker diff covers ISSUER and five UI functions. Nine reviewed
callbacks replace one earlier approval, bringing the initial count to 760 reviewed
and 38 open, including six issuer exchange callbacks. The verifier refused 18
location and digest changes and five helper edits. Chromium exercised both
pages with defaults and renamed fields, missing custody, duplicate keys,
denial and verified signatures. The browser intercepted all requests.

## Independent artifact selection check

Rebuilt both the shared editor and shared forms with the native and portable
engines. The two emitted reviewers agree with the previously reviewed source
except for the staged file lookup in `checkOperations`. The public reviewer
and the nested check now use the same model setting. The earlier decision
build refused a valid request after a field rename.

Run after building both images from the dispatch-model directory.

```sh
node tests/shared-editor.mjs
for image in shared-editor shared-forms
do
  node tests/release-artifact-review.mjs "--$image"
  node tests/release-artifact-review.mjs "--$image" --rename
done
```

Each run supplied both field names, with conflicting kernel data. SCM
and MCP selected the configured collection, and the other collection
was absent from the signed statement. Twelve invalid selections or
changes before signing did not reach the simulated signer. Four invalid
artifact selections failed countersignature checks. These are local
fixtures with a signing recorder.

The independent review binds the two exact callbacks on these images.
The shared editor refused four digest or owner-location changes.
It has 754 reviewed and 44 open callbacks. The forms build has 762
reviewed and 36 open. Both passed 17 script chunks and 86 checks on
each engine. Neither result is a publisher acceptance.

## Editor comparison on proposal-editor

[The comparison](proposal-editor.json) covers 8,000 editor cases from
1d51b81a to 307a71f2 and 30 altered-function refusals. Its outcomes,
rules, callback list and function refusals match the separate editor-choices
comparison. The real preview was rebuilt on each image. Both native signing
comparisons matched 8,832 cases (5,820 accepted, 3,012 refused), with 1,693
deciding changes and four checks repeated elsewhere. Both engines rejected
all five issuer UI changes on shared-forms.

```sh
for mode in --editor-choices --proposal-editor
do
  node tests/signing-journey.mjs "$mode"
  node tests/workspace-editor.mjs "$mode"
done
node tests/issuer-forms.mjs --shared-forms --compiler
```
