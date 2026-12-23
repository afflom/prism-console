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

If it stays, three things need a change. `--page` shows each of them.

- It signs `paeBase64` as given. It doesn't compare that with
  `payloadType` and `payloadBase64` in the same package, so the signature can
  cover other bytes than the entry it sends.
- It says when the browser's key isn't in the DNS list, but it signs anyway.
- It writes the DNS keys into its script with `JSON.stringify`. A value with
  `</script>` ends the script there. Only someone who controls the DNS record
  can do that.
