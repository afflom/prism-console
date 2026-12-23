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
- `tests/composed-review.mjs --browser-probes`: 152 browser and 70 worker sites
  carry over. Two worker helpers are left out, because the live and response
  steps change `serveGraphPreview` around them.
- The dispatcher and identity checks pass again.
- The group stays open for independent review. 15 nonempty groups and 579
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
