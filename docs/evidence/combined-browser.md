# Combined browser measurement

From `build/dispatch-model`, start with the ordered browser (8360bb8d).
Build the two independent comparison images from issuer-transport and
recovery-page, respectively. Use a fresh output path for each build.

```sh
node bootstrap/measured-operands.mjs --editor-flows
node bootstrap/measured-operands.mjs --edge-dispatch
node bootstrap/measured-operands.mjs --combined-browser
node --expose-gc tests/stage.mjs --bundle build/combined-browser.json
node tests/combined-browser.mjs
node tests/installed-intents.mjs --combined-browser
node tests/reader-display.mjs --combined-browser
```

The last command also exercises the historical reader images. The two
browser tests use Chromium and isolated inputs. The combined output is
7,996,987 bytes with SHA-256
`72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800`.
Its source is `blake3:d31ba016cdc520c149ed25829a87fbd8b35888d97d2f92f7f141df889aa447f1`.

The worker must match edge-dispatch byte for byte. The runtime comparison
allows the editor rules and their compiler guard, plus the worker dispatch
rules and its compiler service. The controller retains the browser ordering
changes. The kernel uses the [smaller data template](unused-data.md).
The review at 2988284 compares all 557 reviewed callbacks with the three separate
inputs by module, enclosing row, name, digest, category, owner and count.
328 model-target callbacks remain open. The image is for capacity and
assembly checks. It carries no issuer evidence, acceptance or selection.

## Combined reader, editor and account flows

Use the existing combined-browser.json (72effce9) as the only build
input. The last three commands compare the result with separate inputs.
The comparison needs issuer-transport.json (e78f20a3) for account-flows.
Skip generation of outputs already present at the expected digest.

```sh
node bootstrap/measured-operands.mjs --combined-flows
node bootstrap/measured-operands.mjs --account-flows
node bootstrap/measured-operands.mjs --combined-editor
node tests/combined-flows.mjs
```

The first command applies display-session and session-pins before the
reader, editor and account changes. Reader includes stream routing.
It builds all three compiler guards together, then installs their rule
sets in one pass. The separate stage-ports change is outside this build.

Native and portable outputs match at 8,025,951 bytes, SHA-256
`c1194cc961fc2da37f45bb2ce19875d2b5b0bb2572e096b202ebd74bf2d1a613`.
The worker stays byte-identical. The remaining 362,656 bytes are
measured before the two evidence documents are regenerated.

At the initial review, 557 callback reviews matched the separate
inputs and 315 model-target callbacks remained open. Every review
must have the same asset, group, name, kind, body digest, category,
owner and multiplicity in a comparison input. The account and editor
groups also have to preserve every reviewed input. One change to each
of the three rule sets was refused. The routed stream filter and
notification capture different local names, so the old stream review
does not apply unchanged. This build has no publisher verdict.

### Reader integration on c1194cc9

With reader-flow and the historical display and navigation comparison
images present, run the following from build/dispatch-model.

```sh
node tests/reader-inventory.mjs --combined-flows
node tests/reader-flow.mjs --combined-flows
node tests/browsing-overlap.mjs --combined-flows
node tests/reader-display.mjs --combined-flows
node tests/installed-intents.mjs --combined-flows
node tests/browsing.mjs 8000 build/reader-flow.json build/combined-flows.json
```

The 56 reader sites matched 0efd278a including the 12 display reviews.
All 8,000 paired sessions agreed. The combined build passed ten displays,
twenty substitutions and fifteen navigation overlaps with no stale updates.
In Chromium, J-13 identified each of 163 individual flow replacements and
163 detached receivers by target and event, including later registrations
for shared operations. This isolates the registration check with synthetic
prerequisite results. The test also rejected 95 intent omissions and
attributed 315 faults. The scoped pin checks passed through lock, failed
read, account switch, return, unpin and reload.
