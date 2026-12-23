# The last three worker groups

This reviews the 19 open callbacks of `serveGraphPreview` (11),
`runKernelRequest` (3) and `renderBootstrapAnchorHtml` (5) on the common input
`e78f20a3`. The same worker (`d57cb58f`) is in `61f5683c` and `aed2bfaa`. This
branch wrote none of these functions. No image changes.

| | Callbacks |
| --- | ---: |
| Shared adapters, cleared | 11 |
| Still decide something that no model holds | 8 |
| Open target callbacks on `e78f20a3` | 481 → 470 |

A cleared callback is bound to its bytes, its enclosing function and the whole
image, in [worker-dispatch.mjs](../../build/dispatch-model/verifier/worker-dispatch.mjs).

## Shared adapters

| Adapter | What it does | Its inputs | Effects |
| --- | --- | --- | --- |
| `executeMachine` | runs one event of a UML machine, after comparing every state and event of all machines with the kernel | `builtInPrisms` of the UI model | none, host calls are refused |
| `runSavedMachine` | checks a saved revision against its report, then runs a machine or flow of it | the revision and its report | none |
| list step of `execute` | passes each path of a batch to the single read | the kernel's effect | those of the single read |
| `validKey` | accepts one spelling of 32 bytes | the caller's value | none |
| `reject`, body insert | answer with a status, and put the finished panel in the page | `edgeDisplay.preview` | none |
| body reader | gives the kernel an empty body when the connection ends early | the request | none |
| `renderPublisherView` | shows the publisher page | `edgeDisplay.running`, three facts of the manifest | none |
| `esc` | writes text into HTML | the caller's value | none |
| `getCidPath` | looks the published address up once, when first needed | the DNS record | one IPNS lookup |
| prefix check | finds the first prefix that fits the path | `manifest.dynamicPrefixes` | none |

## How it was checked

[worker-dispatch-review.mjs](../../build/dispatch-model/tests/worker-dispatch-review.mjs)
loads the emitted worker, works every answer out again from the models, and
compares results and effects in order.

| Part | Compared |
| --- | --- |
| `--flow` | 4,000 tool calls on the current protocol, and 4,000 on another one |
| `--loop` | 4,000 requests through the effect loop, 4,000 previews |
| `--build` | 1,000 random machines, 3 of the installed ones on the real kernel, 25 altered revisions, 18 replays |
| `--page` | 4,000 requests to the worker's entry, the publisher page, and the recovery page's own program with real keys |

`--refusals` makes 22 changes to the worker, one at a time. The comparison
fails on each. Among them: a skipped digest check, a second write in one call,
a read that the running workspace didn't make, a key in a second spelling, a
machine that reaches the host, and a value written into HTML unescaped.

```
node tests/worker-dispatch-review.mjs 4000
node tests/worker-dispatch-review.mjs --refusals
node tests/composed-review.mjs --issuer-transport
```

## Integrated review

Each suite loads a separate instance of the emitted worker. The original
combined command reused the flow suite’s replacement for the kernel
request handler in the loop suite. The single command above now runs
all four suites in one process with isolated replacements. The page
checks use disposable keys and a simulated ledger. They reproduce the
recovery findings below and confer no approval on that signing path.

The common image retains eight open worker sites. Five are in the preview
group, one is in the kernel request group and two are in the bootstrap
group. On the ordered browser build the composition check rejected moving
each of 250 browser and 108 worker sites. The navigation check separately
compares all 109 reviewed worker sites, including the pre-existing
page helper outside the movable set.

## Hard-coded decisions

| Function | Decides in code | Missing in the model |
| --- | --- | --- |
| `serveGraphPreview` | the query that reads the workspace and its proposals, the form of a candidate ID, the panel's markup | `edgeDisplay.preview.query`, and a view for the panel |
| `compareIsolated` | the two ledger addresses that a replay may read, and that a comparison without a reference first reads `get_workspace` | a `replay` section: allowed reads, first call |
| `inspect` | the address, method and path of the replayed call, and which answer counts as complete | `replay.request`, beside `workspaceProtocol` |
| `execute` | which effects a replay runs, records, answers itself or refuses | `replay.effects`, one row per effect |
| `runWorkspaceFlow` | the draft key's header, that a call with `instance` is compared without a reference, and eleven refusal codes | `workspaceProtocol.draftKey` and `.refusals`. `workspace_permit` can already say `isolated` |
| `runKernelRequest` | the order preview, projection, identity, grant, flow, kernel, and that `*.workers.dev` stands for `prism.uor.foundation` | `edgeCalls.routes` and `edgeCalls.origin` |
| worker entry `fetch` | the same host rule again, the order bundled file, chunks, gateways, recovery page, the cache time per path, and the connection rule of the recovery page | the same two, and rows for cache times |
| `renderBootstrapAnchorHtml` | the whole recovery page: its program, key store name, package fields and signing order | see below |

## The recovery page may be optional

`renderBootstrapAnchorHtml` shows a page that signs a kernel statement when the
worker has no kernel. With a kernel it shows the publisher page instead. I
found no journey in MIGRATION.md that uses it. An initial distribution could
answer 503 with the diagnostic header, as the worker entry already does for
other requests without a kernel. The publisher would have to confirm that a
first kernel, or a repaired one, can be anchored without this page.

If it stays, three things need a change. `--page` shows each of them. All three
are corrected [below](#recovery-page-correction-on-the-issuer-control).

- It signs `paeBase64` as given. It doesn't compare that with
  `payloadType` and `payloadBase64` in the same package, so the signature can
  cover other bytes than the entry it sends.
- It says when the browser's key isn't in the DNS list, but it signs anyway.
- It writes the DNS keys into its script with `JSON.stringify`. A value with
  `</script>` ends the script there. Only someone who controls the DNS record
  can do that.

## Recovery page correction on the issuer control

The optional `--recovery-page` step keeps the original image available.
It replaces only the offline program in the edge driver. The emitted worker
is byte-identical outside renderBootstrapAnchorHtml, including the request
router. The manifest path still returns the publisher view.

The browser checks the whole package before enabling signing. For every
item it reconstructs DSSE pre-authentication encoding from the UTF-8
payload type and the decoded statement, compares it with the supplied
encoding and signs only the reconstruction. A changed textarea invalidates
the selection. Both the stored ID and exported public key must match a DNS
publisher entry. The page derives the PEM from this key and verifies each
signature locally before posting. Runtime strings enter the inline program
as JSON with less-than characters escaped. Key labels use textContent.

The isolated result was 8,316,274 bytes, SHA-256
`f78d6e9fb7e77d43624a8252b45fbc95604b0452eef383f8a0f5983b03ba0e9e`.
The older e78f20a3 worker reproduced the three findings above. The corrected
worker had none in the same local page suite. Both runs exercised 4,000
entry cases. Eleven additional invalid inputs stopped before the first
signature or post, including invalid later chunks, mismatched key metadata,
changed displayed text and a missing authorization. Chromium used a fresh
nonextractable Ed25519 private key in a disposable IndexedDB profile, an
intercepted ledger and a Unicode statement. Independent verification of the
captured envelope, public key and both hashes passed. No live ledger or
publisher key was used. The [independent review](https://github.com/afflom/prism-console/pull/8#issuecomment-8002374560)
confirmed the unchanged HTML text escape helper cc293fa9. Only this
helper regained its generic encoding classification. Package selection,
key authorization and posting decisions in the renderer stay open.

Run from build/dispatch-model after producing build/issuer-transport.json.
Set CHROMIUM to the local Chromium executable.

```sh
node --max-old-space-size=2650 bootstrap/measured-operands.mjs --recovery-page
node tests/worker-dispatch-review.mjs 4000 --page
node tests/worker-dispatch-review.mjs 4000 --page --recovery
node tests/recovery-browser.mjs
node --expose-gc --max-old-space-size=2300 tests/stage.mjs --bundle build/recovery-page.json
```

Native and portable each passed 86 framing, statement and model admission
checks. This exercise does not establish signed release admission.

## The decisions in the model

`--edge-dispatch` continues from the corrected recovery page `f78d6e9f`. It gives
`0236dabf2bb9051482a4ba283433bbc1d90ddc1be7de3113205075f20d11d4f1`,
8,317,219 bytes, 945 more than its parent. Both engines rebuild it byte for
byte. Only the worker changes, and what lists it.

The decisions in the table above are now rows of `runtime.edgeDispatch`, from
[edge-dispatch.json](../../build/dispatch-model/models/edge-dispatch.json).
[edge-dispatch.js](../../build/dispatch-model/src/edge-dispatch.js) applies them.

| Rows | What they say |
| --- | --- |
| `request` | the order preview, kernel, projection, identity, read, grant, flow, and which of them an internal call skips |
| `hosts` | which host name stands for which other one. Both places read it |
| `flow` | the draft key's field and header, the mark for a call without a reference, eleven refusal codes |
| `replay` | the origin, the first call, and for each effect whether a replay repeats, answers, runs, records or refuses it |
| `preview` | the query, the form of a candidate and a revision, and the parts of the panel |
| `entry` | the order from kernel to the last answer, the headers, cache times, statuses and texts |

The ledger addresses and the replayed call come from `releaseSelection` and
`workspaceProtocol`, which already had them.

**One difference:** a tool answer names the version of `workspaceProtocol`. It
was always `2.0` before. The model says `2.0`, so nothing changes today.

**Still in code:** the recovery page itself, the form of a draft key (32 bytes),
and what each named step does.

### Checks

- **Behavior:** `worker-dispatch-review.mjs --image=edge-dispatch` finds the
  same answers and effects as on the common input, in the same 4 parts.
- **Rows matter:** `--rows`, and a third set of 4,000 tool calls, change the
  rows and leave the functions alone. The answers follow the rows.
- **Altered workers:** the comparison fails on all 11 changes to the new
  functions.
- **Inventory:** `edge-dispatch.mjs` finds that only the 12 listed functions
  and the new declaration differ from the parent. The other 332 reviews stay.
- **Altered rules:** the verifier refuses 11 altered functions and 6 altered
  rule sets. The compiler refuses 3 more on both engines.
- **Staging:** all 15 script chunks pass on both engines, and 86 stage checks.
  The first draft built a pattern at run time, which staging refuses. The rows
  now give a length and the allowed characters.

### Initial dispatch measurement

Before independent review the parent had 466 open target callbacks and
the child had 501. The original run did not cover independent assembly,
Chromium or a live client. The same step also built on `d020162a` before
its staging correction, with the same worker.

```
node bootstrap/measured-operands.mjs --edge-dispatch
node tests/worker-dispatch-review.mjs 4000 --image=edge-dispatch
node tests/worker-dispatch-review.mjs --refusals --image=edge-dispatch
node tests/edge-dispatch.mjs                 # also --rules, --functions 0/2, --compiler 0/3
node tests/stage.mjs --bundle build/edge-dispatch.json
```

### Independent dispatch review on 0236dabf

At `dcff001` the optional worker had 421 open and 572 generic callbacks.
Independent review moved 32 into the generic count, leaving 389 open and
604 generic. The 993 callbacks are conserved. The shared `51a56416`
build still uses the recovery worker and stayed at 399 open and 637 generic.

The eleven function declarations contain 42 callbacks. The twelfth changed
binding exports an object referring to `serveEntry` and adds no callback.
The review in `verifier/edge-dispatch-sites.mjs` covers the following sites.

- Three preview closures wrap a response, escape text and insert the panel.
- Six sites in `spelledWith`, `dispatchFits` and `publicHost` apply the supplied
  alphabet, length, path, query, facts and ordered suffix rules.
- Four replay sites interpret the effect table, match named ledger reads
  and carry the protocol envelope. One separate closure hashes its input.
- Two flow closures construct RPC responses. Four kernel call adapters
  invoke the named exports and one fallback supplies an empty body.
- Six sites in `kernelAnswer` apply cache invalidation, response bytes,
  stream keepalives and cleanup on cancellation or abort.
- Five entry closures resolve a CID, interpolate the ledger origin, encode
  JSON and match supplied route or cache conditions.

Ten decisions remain in code. Preview checks the view and candidate.
Isolated comparison selects eligible stored revisions and the reference.
The workspace flow controls draft authorization, channel, single write
and confirmation, with a nested key width check. Kernel dispatch special
cases draft signing and grant completion. Entry retains routing and
fallback choices plus four helpers for gateway HEAD handling, tag choice,
recovery rendering and diagnostics.

Run from `build/dispatch-model` with the parent and child above.

```
node tests/edge-dispatch-sites.mjs
node tests/edge-dispatch.mjs
node tests/edge-dispatch.mjs --rules
node tests/edge-dispatch.mjs --functions
node tests/worker-dispatch-review.mjs 4000 --image=edge-dispatch
```

Each of the 32 approvals refused both a moved site and a changed body.
All 412 other reviews were preserved. Six modified rule sets and eleven
changed functions failed verification. The emitted worker passed the
alternate rule, replay isolation, RPC refusal, cache and stream controls.
The session replay used local host substitutes and reported no findings.
These checks do not establish hosted behavior or release admission.

## Worker review on the signing reader

The separate --worker-review input starts at d8319ec2. It changes
the worker and leaves the controller bytes alone. Both engines built
8,069,661 bytes with SHA-256
`de539338004304a4a37bbef9949dc629beb62756700512d79d4795f924ca2fe6`.
Use the reader-signing fixture and run from build/dispatch-model

```sh
node bootstrap/measured-operands.mjs --worker-review
node tests/worker-review.mjs
node --expose-gc tests/stage.mjs --bundle build/worker-review.json
node tests/worker-dispatch-review.mjs 4000 --image=worker-review
node tests/worker-dispatch-review.mjs --image=worker-review --refusals
```

The [review model](../../build/dispatch-model/models/worker-review.json)
supplies the preview query method, fields, export and view checks,
revision eligibility and output names, starting phase, permit and
dispatch exports, draft key spelling, write limit and reply checks.
The adapter still checks the bytes of saved assets, canonical key
encoding, authentication, permission and confirmation. Raising the
modeled write limit cannot authorize a second draft write.

All 656 existing reviews matched. The four changed sites under
serveGraphPreview remain open for independent review. The test refused
three altered functions, four rule changes and a stale compiler guard.
Each engine passed 16 script chunks and 86 admission controls.
The replay exercised the alternate model, including an independently
named permit that denied the operation. All eleven worker mutations
were detected. The replay uses isolated host substitutes. The enrollment
build and the earlier publisher checks have a different worker.

Run `node tests/worker-review.mjs --compiler` to replay four compiler
faults. Both engines rejected the changed preview export, release
eligibility, write ceiling and key width with INVALID_RELEASE_SELECTION.
The isolated Chromium and MCP test
`node tests/flow-resume.mjs --worker-review` created and dispatched a
private flow, reopened its head after restarting, confirmed the first
step and advanced to the last step. It verified exactly one delivery
and refused an obsolete head, conflicting delivery and invalid seal.

## Identity projection review

From the same signing reader d8319ec2, use the following commands in
build/dispatch-model with a fresh output. This variant includes the
three worker rules above. It keeps the page unchanged.

```sh
node bootstrap/measured-operands.mjs --projection-review
node tests/worker-review.mjs --projection-review
node tests/identity-exchange-review.mjs 6000 build/projection-review.json --projection-review
node tests/worker-dispatch-review.mjs 4000 --image=projection-review
node --expose-gc tests/stage.mjs --bundle build/projection-review.json
node tests/worker-review.mjs --projection-review --compiler
```

Both engines produced 8,072,407 bytes with SHA-256
`efe670991b4f842ad424cc2d640cb3107317eb9471ecf06b652f6d4b3418f97c`.
They checked 16 chunks and 86 admission cases each. The exact inventory
retains 656 reviews with 195 open. The four INTEROP callbacks still
need independent review.

The actor table determines which GraphQL queries and fields supply
the subject, key and revocation state. The worker consults the model
for exchange order, missing input responses, lifetime lookahead and
verified reply fields. The first snapshot stays in scope until the
second actor read. An earlier trial lost that snapshot, so the test
requires a valid exchange before exercising any changes.

The worker and page each matched 6,000 independent cases including
1,512 verified worker replies and 1,028 verified page results. The
harness separately changed five model values to demonstrate their
effect. A statement valid on receipt failed after the second read
when the required lifetime increased. Of 155 changes to the shared
identity policy, only the external binding name was invisible to
both consumers in this harness. The separate 4,000-case dispatch
comparison reported no differences. Changed helper bodies, rule
documents and a stale compiler guard all failed verification.

## Kernel request policy

The request variant includes the corrected projection and the worker
review on the same signing reader. The checked model supplies the
origin scheme, authorization field, grant completion condition, effect
and export names, and failure messages. The request loop still has its
independently checked 48-step bound. The draft signer continues to
handle a direct anchor or the first item of a batch.

```sh
node bootstrap/measured-operands.mjs --request-review
node tests/worker-review.mjs --request-review
node tests/worker-dispatch-review.mjs 4000 --image=request-review
node tests/worker-dispatch-review.mjs --refusals --image=request-review
node --expose-gc tests/stage.mjs --bundle build/request-review.json
node tests/worker-review.mjs --request-review --compiler
```

Both engines emitted 8,073,637 bytes with SHA-256
`28cbccd01713e03d0d40f3faa9c7dfd4da6c4802beffba21ecaeca9f7e61dfc5`.
All 16 script chunks and 86 staging checks passed on each engine.
The verifier refused six altered helpers, four model changes and an
old guard. The dispatch comparison found no differences, including
a separate test varying only the model to route grant completion,
consent, direct and batch signing and an ordinary response. All 15
introduced faults were detected. No callback approval is added here.
