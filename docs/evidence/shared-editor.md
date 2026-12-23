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
