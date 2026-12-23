# Self-test rules

`--browser-probes` on `--combined-response` moves the rules of the in-page
self-test into `runtime.browserProbes`: the requests and their options, the
inputs of the refused proposals, the addresses, element names and selectors, the
stored name, the codes and the texts. `models/browser-probes.json` has 200
values.

| Variant | SHA-256 | Bytes left |
|---|---|---:|
| `--combined-response` | `515d805dd84e15a9c847812a1dc30bbca80bd7c26a8c1a9afe200f41d53b0e7e` | 88,760 |
| `--browser-probes` | `b758f28b790325862095517dd5e28c0ed40b21789695fa9e3eefd6fcdf5cd708` | 83,083 |

`--combined-response` is the preview response step of 4ea180a on the combined
image. Native and portable rebuild both of them byte for byte.

**The old boundary stays.** The console model's `browserMeasurements` can be
edited. It still only picks a port by name and describes how to read the result.
It can't add a request, a selector or an input. Those are in the new rules, and
the compiler refuses any other version of them.

## What is still code

- `probeSources` lists the 23 ways a port can reach the network, storage and the
  page. A port names one of them with its arguments.
- `probeProject` is the reader of the measurements. It is the same text as in
  `5f55d2ca`, moved out of `browserSamples`.
- `runInPrismTestnet` decides the order: probes, journeys, diagnostics, intents,
  summary. It also decides that a run stops without compilation evidence.
- `evaluateBrowserProbe` has the two tests, `equals` and `minimum`.
- `intentFaults` compares the bound actions with the declared digests.

## Checks on `b758f28b…`

- `tests/browser-probes.mjs`: 12,000 random sessions are equal to
  `515d805d…` in requests, page, storage, texts, result and errors. They cover
  each measurement, the probe conditions, the intent check and complete runs,
  with refused requests, missing elements and changed models.
- 198 of 200 changes to the model change a session. The other two are the empty
  names of the steps that keep no value.
- Eleven altered functions and two altered rules are refused by the release
  review, and an altered rule by the compiler on both engines.
- 86 staging checks on each engine, and the ownership review.
- `tests/composed-review.mjs --browser-probes`: 160 browser and 70 worker sites
  carry over. Two worker helpers are left out, because the live and response
  steps change `serveGraphPreview` around them.
- The dispatcher and identity checks pass again.
- The group stays open for independent review. 15 nonempty groups and 572
  application callbacks are left.
- Not run: Chromium and a live Testnet.

## Reproduce from build/dispatch-model

```sh
node --max-old-space-size=2300 bootstrap/measured-operands.mjs --combined-response
node --max-old-space-size=2300 bootstrap/measured-operands.mjs --browser-probes
node tests/browser-probes.mjs 12000
for part in 0 1 2 3; do node tests/browser-probes.mjs 2400 --rules $part/4 & done; wait
node tests/setup-refusals.mjs --browser-probes
node tests/setup-refusals.mjs --browser-probes --compiler
node tests/composed-review.mjs --browser-probes
```

## Independent integration review

The verifier starts the self-test group at the projected `probes`
declaration whenever the model is present. Previously the group
began at `browserSamples`, so the new source adapters were attributed
to the preceding account group. The full account section is identical
across this change. It retains 82 application callbacks. The self-test
has 64 on b758f28b and 56 on 515d805d. No self-test callback is
reclassified by this correction.

Both engines reproduced both images. A separate 12,000-session replay
found zero behavioral differences. The [display comparison](browsing.md)
checked the nine owners on both images against their previous bodies.
All 64 Chromium display sessions passed. The composed review verified 180
browser and 70 worker sites and rejected their relocations and 38 changed
release fields on each image. Three earlier worker reviews stay out because
of changes to the preview and bootstrap code.

| Distribution | Application | Generic | Open groups |
|---|---:|---:|---:|
| 6d0bb02f | 541 | 426 | 15 |
| 515d805d | 544 | 423 | 15 |
| b758f28b | 552 | 423 | 15 |

```sh
node tests/browsing-display.mjs --browser-probes
node tests/composed-review.mjs --combined-response
node tests/composed-review.mjs --browser-probes
```

For the durable comparison use the browser runner at 7ce849a with
b758f28b as build/browser-probes.json. Keep the private report outside
version control.

```sh
node --max-old-space-size=2520 tests/cross-os-identity.mjs --measurements \
  --personal --graph --approval --durable --bundle build/browser-probes.json \
  --evidence build/peer-probes.json
```

Chromium 151.0.7922.34 and Node v22.23.2 reproduced all 12 identity
scenarios without page errors. SQLite reopens verified 6, 9 and 15 signed
entries. The active run passed 26 probes and 35 journeys. Revocation left
25 probes and 33 journeys. Each rejected 17 altered records. The scope,
persistence, probes and review matched the earlier public peer-persistence
record. The kernel SHA-256 was
`ef9d766f013e16e86cd8e283c3187bb265625d8b0a03cee6557c9bbea3394cb1`.
This is a local publisher storage test. J-29 and J-32 remain unobserved.

## Independent measurement reader review

On b758f28b, probeFetch and probeGraph pass through request inputs and
select the requested result. The other five owners read paths, sequence
ports, project values and evaluate supplied conditions. The review covers
15 of 64 callbacks in browserSamples, including nested functions. Each
requires the exact image, callback digest and owner location. It excludes
the source implementations, intent fault injection and Testnet sequence.

Run `node tests/probe-readers.mjs` on that build to exercise the emitted
readers with synthetic transport responses, missing values, unknown
sources, ordered and parallel steps, and malformed checks. Run
`node tests/composed-review.mjs --browser-probes` to check the individual
locations, rejected substitutions and the remaining inventory.

## Independent measurement source review

Run `CHROMIUM=/usr/bin/chromium node tests/probe-sources-review.mjs` on
browser-probes, combined-account-views and account-transport. The test
checks all three distributions and the emitted source object, then runs
the identical code with a Chromium document and local responses. It
checks ordered requests, failures, invalid JSON, denied replies, field
selection, missing elements, attribute lists, styles and feature checks.
There are no external requests.

The review covers 15 object members and their four nested callbacks.
The verifier checks each callback within its named property and pins the
image and callback bytes. The members for trials, stream extraction,
compilation, written output, cross-OS checks, navigation, schema loading
and storage remain open, as do fault injection and Testnet execution.
Use tests/composed-review.mjs with each of the three build flags to
replay the callback substitutions and location checks.

## Independent markup and storage review

The later review covers four additional sites within two properties of
the same emitted source object. The `written` reader and its two callbacks
compare caller-supplied verb/name combinations against the serialized DOM,
in order and with case preserved. A match only records text presence.
It cannot establish that a command works. The `stored` reader round-trips
a caller-supplied JSON value at a temporary key and removes the key in
a finally block. Chromium exercised distinct names, an unrelated entry,
a changed read, denied reads and quota failure with isolated storage
substitutes. It also checked case, ordering, duplicate names and absent
text in a real document. No traffic left Chromium.

From build/dispatch-model with the corresponding images already built,
run the complete comparison or pass a subset of the image options.

```sh
CHROMIUM=/usr/bin/chromium node tests/probe-sources-review.mjs \
  --issuer-pages --issuer-transport --browsing-order --latest-navigation \
  --latest-order --journey-readback --ordered-readback --drawer-collection --recovery-page
node tests/composed-review.mjs --browser-probes
node tests/composed-review.mjs --issuer-transport
node tests/composed-review.mjs --ordered-readback
```

The interpreter review leaves trial, stream, compilation, cross-OS,
navigation and schema operations open. Fault injection, Testnet sequencing
and the definitions of the measurements are separate decisions.
