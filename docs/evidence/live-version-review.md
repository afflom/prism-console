# Reviewing a graph change after promotion

This is a separate successor to the 5f55d2ca combined issuer and browser
checks build. From build/dispatch-model, with that build in build/ and
the test dependencies installed, run

```sh
node --max-old-space-size=2700 bootstrap/measured-operands.mjs --live-version
node tests/live-version-review.mjs
node tests/effect-dispatch-review.mjs 40000 build/live-version.json
node tests/signing-adapter-review.mjs build/live-version.json
```

Native and portable rebuilt the same 8,350,001 bytes, SHA-256
`4381b08108de40760763a26e5b04432b5764419dddb11b37ee9278ce1cee71ba`.
The remaining 38,606 bytes precede the witness and transcript.

The original worker stopped the enrolled user's prepareGraphDeltaStatement
twice at its 32-iteration limit after a real promotion. Diagnostic tracing
found 35 effects and a response on iteration 36. The request loop now
allows 48 iterations, leaving 12 beyond that observation. The preview
loop retains 32. The regression compares the complete emitted worker
against the parent with only these bound changes. All 62 policy changes
were observed across 40,000 effects. The signing adapter checked 20
requests, 96 schedules, 38 steps and seven controls with 80 refusals.

For a graph proposal, the live version and revision form the parent.
The installed version remains the floor. The installed default applies
at that floor. For later canonical versions the browser independently
recomputes the next minor version with patch zero and verifies the
worker's statement and receipt. Artifact proposals still require the
installed parent, explicit successor and staging evidence. Approval
and promotion re-read the same revision and version before signing.
The emitted checks refused a stale revision, changed patch on the
same parent, wrong target, explicit graph override and locked custody.
No new host review credit or publisher acceptance is implied.

The #27 Chromium driver confirmed the sequence on these bytes. It
stored a private draft at 1.52.0, performed an independent signed
promotion to 1.53.0, confirmed the rebase and found the exact 1.54.0
proposal and operations in the queue. The initial attempt with an
unissued member failed. The success used a disposable directory entry
for the browser's own enrolled key with contributor scope. The ledger
was in memory. The rebased proposal was left in the queue.

## Readback after promotion

The initial submission succeeded but the built-in graph and personal
diagnostics compared the new workspace against the installed compilation
parent. The first change below separates those checks. A live revision
above the installed floor must match exactly one promoted proposal at
that revision and version. The enrolled user's graph submission must
name that revision and the next minor version. Personal publication
saves only a digest of the prior head and checks it after reload.

```sh
node --max-old-space-size=2700 bootstrap/measured-operands.mjs --live-readback
node tests/live-readback.mjs
node --max-old-space-size=2700 bootstrap/measured-operands.mjs --live-continuity
node tests/live-continuity.mjs
```

Both engines reproduced 4550c7e6 and then f56572cc. On 4550c7e6 the
enrolled Chromium browser confirmed the private draft, rebased parent,
queue operations and dismissal before and after peer revocation.
Eleven handoff substitutions failed.

The second change covers MJ-38. Direct GraphQL and MCP must agree
on the live workspace. After promotion both returned 1.53.0 while
the checkpoint specification remained 1.52.0. The browser requires
a matching live head and promoted queue entry for a changed workspace.
It retains the original checkpoint version, barrier, restore and
tamper checks. Seven transport controls exercised request ordering.
Eight altered browser statements and two request budget changes
failed the inventory checks. These declarations identify application
code only. The inventory increased from 909 to 912 callbacks, with
no additional generic review assignments.

## J-24 approval on the live parent

On f56572cc the combined approval driver observed no candidate preview
after promotion. The queue filter still required the installed parent.
When a session has a confirmed approval, the new reader checks the
live version and revision against the promoted history before filtering
the queue. It re-reads the head after the preview before reporting the
approval. Anonymous previews retain the installed baseline.

```sh
node --max-old-space-size=2700 bootstrap/measured-operands.mjs --live-approval
node tests/live-approval.mjs
node tests/signing-adapter-review.mjs build/live-approval.json
node tests/effect-dispatch-review.mjs 40000 build/live-approval.json
```

Both engines produced 8,351,943 bytes, SHA-256
`130ee59016490023b5e9368ba547b38716b8026cca93d2afc765a3b01183601a`.
The emitted J-24 function accepted a confirmed preview on both
parents. It refused four changes to the version or revision during
preview, a stale preview response, a stale queue entry and two invalid
histories. The signing adapter rejected 80 alterations and the dispatcher
detected all 62 policy mutations. These controls do not activate a release.

## Preview after a graph promotion

On 130ee590 the browser selected the right proposal but the worker
returned HTTP 404. The compiled release.preview rule compared its parent
with the installed revision. The new worker requests the workspace and
proposal queue in one GraphQL read. The rule checks the current revision
and, for a different parent, requires exactly one promoted row matching
both version and revision. A staged artifact cannot take that path.
Array-only callers remain restricted to the installed revision.

```sh
node --max-old-space-size=2700 bootstrap/measured-operands.mjs --live-preview
node tests/display-adapter-review.mjs build/live-approval.json
node tests/display-adapter-review.mjs build/live-preview.json
```

The second image has 8,354,016 bytes and SHA-256
`b3b26e96cd3c2b9e2891da4d0884badab4801b357f88341d7a477e2915be7552`.
Each engine checked four successful responses and 24 refusals including
missing, stale and ambiguous history. The test substitutes only the
worker's queue read. It checks response headers, escaping and projected
content using the actual compiled rule. It also parses the running and
offline publisher shells. The offline script still handles keys and
ledger submissions. The preview handler still chooses a machine,
invocation and response. These checks do not establish that either
handler is generic or that the inline script is modeled.

To integrate on combined-paths (352aa7f3), use
`bootstrap/measured-operands.mjs --combined-live-preview`. Each controller
edit now locates a unique operand by its original text. The four
incremental library outputs on issuer-browser-checks remained identical
when replayed through the new lookup.

### Combined and editable offline view

The combined build produced
`6651655412c6415b005da2f266ac75170c4c3470b65d19834bb4c4038c14afce`
(8,352,695 bytes). The #27 public projection after promotion, rebase
and approval matched b3b26e96 except for the image and kernel digests.
It passed 35 of 37 active and 33 revoked, including both J-24 previews.
J-29 and J-32 remain missing.

```sh
node --max-old-space-size=2750 bootstrap/measured-operands.mjs --edge-response
node tests/display-adapter-review.mjs build/edge-response.json
node --expose-gc tests/edge-response.mjs
node --expose-gc tests/edge-response.mjs --portable
```

The child is 8,355,857 bytes with SHA-256
`51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e`.
The worker reads preview headers, denial codes, parameter, shell and
response header names from the source. The verifier checks their exact
values independently. The eight offline labels use the existing escaping
function. With both empty and populated key lists the default offline
HTML matched the parent byte for byte.

The graphical editor and MCP expose setBootstrapTitle. Both engines
rebuilt a child with a changed offline title and identical running page,
library and Wasm. Both rejected five invalid titles. Every omitted
preview field failed verification. The original 158 forms and all 41
direct controls submitted in Chromium. The preview handler passed four
responses and 24 refusals on each engine. The active recovery script
and outer handlers remain in scope for runtime admission.

### Independent callback review on the two live graph builds

Use the combined-paths parent (352aa7f3), both live images above and
routed-headers for the older custody control. From `build/dispatch-model`
with Chromium available run

```sh
for image in combined-live-preview edge-response
do
  node tests/effect-dispatch-review.mjs 40000 "build/$image.json"
  node tests/signing-adapter-review.mjs "build/$image.json"
  node tests/display-adapter-review.mjs "build/$image.json"
  node tests/custody-commit.mjs "--$image"
done
node tests/live-sites.mjs
```

The [site comparison](../../build/dispatch-model/tests/live-sites.mjs)
starts with the 218 individually reviewed callbacks on the exact parent.
It compares complete declarations, checks each named and nested site,
and independently checks the worker inventory. Model inputs must match
outside release.preview and, on the second image, the new preview and
offline display fields and compiler.editDecision. Entirely generic groups
must retain their callback digests and categories.

| Build | Prior sites retained | Held for review | Generic callbacks | Application callbacks |
| --- | ---: | ---: | ---: | ---: |
| 66516554 | 204 | 14 | 364 | 578 |
| 51b916f5 | 203 | 15 | 363 | 579 |

These site counts include the independently checked consent and display
helpers. Moving any retained callback outside its owner failed the review.
The first image changed releaseReview (two sites), runKernelRequest
(nine) and serveGraphPreview (three). The second also changed
renderBootstrapAnchorHtml (one). The verifier keeps those sites in
application scope. Both inventories account for all 942 callbacks.

On each image, 40,000 effects exercised all 62 policy changes. The
signing review covered 20 requests, 96 schedules and 80 refusals.
Each engine passed four preview cases and 24 refusals. The Chromium
custody test now loads the emitted account setup rules. Both builds
refused eight modified controllers and six mixed controllers. Eight
write failures and two failed reads stopped safely. Four disposable
keys signed after reload. Neither review establishes release acceptance.

### Catalogue locals on the prior interpreter

An optional size pass changes local names in the sealed compiler
plans on 51b916f5. This variant is independent of the named instruction
parts and does not install a new rule in compiler.expandPlan.

```sh
node --max-old-space-size=2750 bootstrap/measured-operands.mjs --catalog-locals
node tests/catalog-locals.mjs
```

Native and portable produced the same 8,349,283 bytes with SHA-256
`6f2683025ca6b823d6dea19ac5f009157bef5bf7d99f5da6b8961e2023389eb4`.
The comparison resolves every bind and read by ordinal in 11 changed
local tables. Restoring those names and the catalogue layout recovers
the parent source and library. The Wasm, browser controller, worker and
HTML remain identical. This saves 6,574 bytes and leaves 39,324 before
evidence. The changed source and library still require independent
review. No evidence is transferred from the parent.
