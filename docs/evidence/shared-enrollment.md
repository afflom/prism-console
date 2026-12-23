# Shared enrollment input for #27 and #34

Both engines produced SHA-256
`5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2`,
8,166,693 bytes with 221,914 available before attaching evidence.
Source `blake3:6aedd081c22a2ffca223088d50a92ed654b1d3899c68f40682dbd80d92e736ae`.
Runtime admission is still open.

The build applies the drawer, stream session and retry transformations
in order. The earlier browser model remains in place until the new
compiler can check all three guard changes. It uses the private rows
interaction extension, readback default and complete request worker.
The graph version experiment remains separate.

From build/dispatch-model with the reviewed reader-signing.json,
build only the missing fixtures below. Each build uses a new file.

```sh
node bootstrap/measured-operands.mjs --shared-enrollment
node bootstrap/measured-operands.mjs --private-rows
node bootstrap/measured-operands.mjs --request-review
node bootstrap/measured-operands.mjs --enrollment
node bootstrap/measured-operands.mjs --combined-enrollment
node bootstrap/measured-operands.mjs --stream-session
node tests/shared-enrollment.mjs
node tests/interaction-rules.mjs 8000 --shared-enrollment
node tests/worker-dispatch-review.mjs 4000 --image=shared-enrollment
node tests/drawer-policy.mjs --shared-enrollment
node tests/stream-session.mjs --shared-enrollment
node tests/stream-retry.mjs --shared-enrollment
node tests/stream-schedules.mjs --shared-enrollment
node tests/installed-intents.mjs --shared-enrollment
node tests/flow-resume.mjs --shared-enrollment
node --expose-gc tests/stage.mjs --bundle build/shared-enrollment.json
```

The worker matches 28cbccd0 byte for byte. Relative to 05fb6138 the
page changes only browse, drawerRequest, mcpCall, readback, readbackAct
and subscribeSource. The source comparison checks the whole document,
including the three compiler guard replacements. Both engines passed
17 chunks and 86 checks. The 8,000 interaction sessions (193 drawer
sessions) and 4,000 worker cases matched. All 1,536 stream schedules
passed and eight alterations were detected. Both lost replies were
restored. Late 401s, late retries and unrelated signer changes failed.
The installed page had 163 listeners and 33 row controls. The test
rejected 95 omissions and attributed 315 faults.

## Independent worker approvals

[The independent review](https://github.com/afflom/prism-console/pull/8#issuecomment-8011834207)
covers serveGraphPreview, compareIsolated, runWorkspaceFlow and its
canonical key validator I. The verifier checks each digest and owner
on the exact worker variants and combined builds. All eight digest and
location substitutions failed. On the combined parent 54f2c2b8 this
leaves 704 reviewed and 110 open. The new build withdraws enter and
session on the changed drawer and adds one open callback. The result
is 702 reviewed and 113 open. No approval carries over to a changed
callback.

The private row and request worker compiler runs rejected all five
and four respective changes on both engines. These are checks on
their own source images. Receiver, installation and conformance
results must use the matching shared image independently.

## Independent assembly

With the isolated #27 installation in
build/publisher-shared-enrollment-review.json, run
`node tests/signing-assembly.mjs --shared-enrollment`. The installation
is 8,172,300 bytes, SHA-256
`e24d805dc48d7cbecf7556a88c5885ac3d7fe326a3b99eec96cb8a5206bc7bac`.
The new worker adapter hashes to
`125ad1ef386e8149146398dce07d33ff52a0319d9b53df4a1a04404d036d94da`.
The controller and edge host are the only two service layouts changed
from 54f2c2b8. Both bindings and all 42 assets passed. The rebuilt
kernel hashes to
`e72323f28ddf4d443b5c849d46477607a189329fbef3b75d85bb4f1706db95ef`,
the independent successor to
`bfc5ab5c6f8b0cf91c52dff058462f1a25e6df69baebb441ea2b03cf591f6ead`.
The installation, origin and edit-order negative controls failed as
expected. This comparison confers no release approval.

The shared browser completed the private flow through queue, dispatch,
cold reopening of the same dispatch, confirmation and advancement.
After [the private row review](private-rows.md#independent-review) the
inventory is 708 reviewed and 107 open. The [three additional stream
retry cases](https://github.com/afflom/prism-console/pull/8#issuecomment-8012078225)
remain open on this input. This image is for review only.
