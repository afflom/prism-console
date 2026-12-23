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
