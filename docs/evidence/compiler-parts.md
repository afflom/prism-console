# One combined image, and the compiler's repeated steps

Five composable steps on `--browsing`. The result is one image with the
interaction, identity, account setup, browsing and platform rules and the live
review steps, with 91,926 bytes left.

| Variant | SHA-256 | Bytes left |
|---|---|---:|
| `--browsing-platform` | `b60e1b38…` | 5,965 |
| `--platform-paths` | `7e0bf5e7…` | 27,519 |
| `--shared-plans` | `8c7abbdf…` | 97,055 |
| `--media-labels` | `b991ffdf…` | 97,061 |
| `--combined-live` | `6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be` | 91,926 |

Native and portable rebuild each of them byte for byte. The evidence documents
need about 29,100 bytes.

## Named parts of the compiler's plans

The compiler's instruction plans in `compiler.intrinsicCatalog` repeated a few
steps up to several hundred times, such as "stop if the last call failed".
`models/compiler-parts.json` names 41 of them, and a plan refers to a part as
`["check"]`. They are used 1,469 times.

**This changes the interpreter.** `compiler.expandPlan` has one new rule. A tag
that is no instruction is looked up among the named parts before it is taken
for a host call. #1 lists the interpreter as frozen, pending the publisher's
approval, so please look at this rule first. It is `partRule` in
`verifier/compiler-parts.mjs`.

What the checks show:

- The compiler is built once from the plans written out and once from the plans
  with named parts. The two programs are equal, byte for byte.
- Compared with the parent, one function of the program differs:
  `compiler.expandPlan`. The data and every other section are the same.
- With the parts written out and the rule taken away, the whole source and
  library are the parent's again.
- The release review expands the plans and compares them with a fixed digest.
  A part can't take the name of an instruction, a host call or a service, can't
  contain itself and can't be unused. 89 altered plans were refused.
- `runtimeInterface` reports the digests of the sealed actions with the parts
  written out, so they stay comparable with earlier images.

## Reported digests

A digest that only came with an item was shown as "Verified", and an entry
without one got an invented digest. The media view and the browser now say
"Reported digest", and the entry says "Unavailable". The page differs in these
three texts and nothing else. The receipt check before an app is shown is the
same.

## Live review steps

`--combined-live` applies the version, readback, continuity, approval and
preview steps in that order, as `--combined-live-preview` does on `352aa7f3`.
The live tests and the display adapter test pass on the combined image when
given its name and digest.

## Checks on `6d0bb02f…`

- 86 staging checks on each engine, and the ownership review (37 cases, 26 that
  have to fail).
- `tests/composed-review.mjs --combined-live`: 152 browser and 64 worker sites,
  with the nine of the browsing readers. Each one is refused when it moves.
  `releaseReview`, `runKernelRequest` and `serveGraphPreview` hold reviewed
  helpers and are changed by the live steps. The helpers are the same, and the
  three functions are those of `b3b26e96`.
- The dispatcher: 40,000 random effects as expected, and all 62 changes to its
  policy have an effect. Identity: 6,000 requests and 6,000 answers as expected.
- Account setup: 6,000 random sessions equal to the parent of that step.
- #30's private handoff journey passes in full on both engines, on a private copy
  of this image (`fa3d8c8b…`). 36 altered reports were refused.
- The first review at `eb846f0` left 577 application callbacks in 15 groups.

## Integration review of the same bytes

The combined review checks 152 browser sites and 72 worker sites. It rejects
all 224 relocations and all 38 substitutions of fixed release fields. The
eight worker closures from `bccb915` also pass their behavior checks here.
For the two closures in `serveGraphPreview`, the enclosing function matches
the live preview build `b3b26e96`. Each closure still matches its earlier
identity build by name and digest. These checks apply only to the pinned build.

Chromium rejected eight modified and six mixed controllers, eight failed
writes and two aborted reads. Four disposable keys signed after reload.
This test intercepts enrollment before the network request.

### Remaining application callbacks on `6d0bb02f`

The inventory now counts 398 generic and 569 application callbacks. The
table lists each nonempty group returned by `runtimeReview`. A group may
contain both application behavior and helpers that still require review.
The count alone cannot establish runtime or publisher acceptance.

| Module | Group | Library | Mixed |
|---|---|---:|---:|
| Browser | `recordAccountAction` | 82 | 0 |
| Browser | `ensureLocalCustodyKey` | 70 | 0 |
| Browser | `delegationResults` | 59 | 0 |
| Browser | `rebuildWorkspace` | 57 | 0 |
| Browser | `browserSamples` | 56 | 0 |
| Browser | `roleLabel` | 52 | 2 |
| Browser | `runCrossOsUserInteropCheck` | 45 | 0 |
| Worker | `ISSUER` | 39 | 0 |
| Browser | `APP_STREAM_TYPES` | 34 | 0 |
| Browser | `renderHome` | 29 | 0 |
| Browser | `renderBrowserSurface` | 16 | 0 |
| Worker | `INTEROP` | 12 | 0 |
| Worker | `serveGraphPreview` | 9 | 0 |
| Worker | `renderBootstrapAnchorHtml` | 4 | 0 |
| Worker | `runKernelRequest` | 3 | 0 |

## Reproduce from build/dispatch-model

```sh
for step in browsing-platform platform-paths shared-plans media-labels combined-live; do
  node --max-old-space-size=2300 bootstrap/measured-operands.mjs --$step
done
node tests/compiler-parts.mjs
node tests/media-labels.mjs
node tests/platform-review.mjs 12000 build/combined-setup.json build/combined-live.json
node tests/worker-helpers.mjs combined-live
node tests/composed-review.mjs --combined-live
node tests/custody-commit.mjs --combined-live
node tests/effect-dispatch-review.mjs 40000 build/combined-live.json
node tests/identity-exchange-review.mjs 6000 build/combined-live.json
node --expose-gc --max-old-space-size=2300 tests/stage.mjs --bundle build/combined-live.json
```

The composed review also reads `platform-view.json` and `live-preview.json`.

## Independent interpreter comparison

Run these checks on the pinned platform-paths and shared-plans outputs.

```sh
node tests/compiler-parts-disassembly.mjs
node --max-old-space-size=2600 tests/compiler-parts-independent.mjs
node --max-old-space-size=2600 tests/compiler-parts-independent.mjs --portable
```

The disassembly contains one insertion in function 486, `compiler.expandPlan`.
Removing that insertion restores the previous disassembly exactly. An
independent traversal expanded all 41 names to a maximum depth of four.
Removing the lookup and its table then restored the previous catalogue actions.
For every name, the verifier refused both a self-reference and an extra operand.

With the lookup retained, compiling the expanded plans on each engine produced
the same Wasm as the named plans, SHA-256
`67315208a975681d9b64cd37d4014880f31944e193b855a572a0eb421b695378`.
This checks the two specific builds. The frozen interpreter change still requires
publisher approval.
