# Testnet case evidence for the 1.52.0 contributor image

Run `node first-build.mjs` from the repository root. In `build/dispatch-model`, install the dependencies as in contributor CI, then run `node tests/testnet-verdict.mjs`. The JSON output lists each observed ID, suite digest, case differences and consumer decisions. No signing or publishing is involved.

| Source | Population | What can be established |
| --- | ---: | --- |
| Archived 1.51.0 MCP snapshot qualification | 29 | Count only. The snapshot has no suite revision or case IDs. Which cases it tested is unknown. |
| [Public 1.51.0 MCP observation](testnet-hosted-v151.json), 2026-12-22 | 44 | Kernel 7.8.0 reported 44 caught. Its source names D-1 through D-44. The response does not identify executed rows or a suite revision. |
| Contributor 1.52.0 qualification and development replay | 52 | The snapshot points to the witness inventory. Both engines returned D-1 through D-52. The separate dynamic-rule row reports zero additional tests. |

The offline check invokes the qualification inventory on a fresh kernel, exercises the hosted
comparison client against a separate candidate request handler, then runs the two development engines.
All four return the same 52 IDs and revision. Only the separate public command contacts the deployment.

The source comparison matches the 44 published labels and IDs exactly. D-45 through D-52 are the eight additions. The difference of 15 between the first two counts cannot establish which definitions were added or dropped. The digest of the 52 definitions is `blake3:72296643481d848cc5f5d5839675b2678cfbf0d05e788eac223367ef6a40d0fb`. The passing ordered results, including the dynamic row, have revision `blake3:0fa173462115f0cda4bf7b0f3f28fd1c50d5441d751c46661916c1f7b2d5e4ec`.

## Decisions on the same image

| Input | Emitted browser guard | MCP | SCM GraphQL | CloudEvent |
| --- | --- | --- | --- | --- |
| Complete concern edit | Signal produced | Pass | Admitted | Pass |
| Same signal beside an incomplete edit | Refused | Fail | Refused | Fail |

Both native and portable runs used the generated manager's graph check in isolation, the actual Wasm MCP tool and GraphQL evaluator, and the returned event. The verifier and the generated browser guard rejected 20 evidence changes each, including skipped, absent, duplicated and unobserved rows. The signed-release guard also rejected each at its graph check. No ledger posts occurred.

## Hosted comparison

Run `node tests/testnet-hosted.mjs` separately. It sends the same public evaluation request and exits unsuccessfully when evidence is missing or stale. On 2026-12-22 the public endpoint returned 1.51.0 with no result inventory or battery revision. The captured JSON above is the independent health call without operations. Neither call provides hosted qualification of the new image.

This covers the graph and its telemetry. The browser's separate journey notification still requires a full session with observable postconditions. A graph pass grants no credit for those journeys.
