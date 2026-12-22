# Machine journey replay through fresh MCP sessions (PR #28)

Work branch: `migration/machine-journeys`. The runs used the branch merged with `main` at `7b45344`.
Of the declared inputs, #13 and #16 were in that baseline; #15, #18, #19 and #26 were not, and #24 is
not merged. The branch was merged with `main` at `21a861e` afterwards and the runs were not repeated:
that merge changes none of `first-build.mjs`, the seed, `tests/runtime.mjs`, `tests/fixtures.mjs` or
`verifier/policy.json`, so the candidate bytes below are the same. Candidate:
`build/dispatch-model/build/handoff-files-child.json`, SHA-256
`197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`, kernel SHA-256
`e60b1251eb3fd632fb8f0bcc54691e4217d5228b8e94ba9f4c8d6f3cbc60896c`, version 1.52.0.

**This is a fixture run.** Node.js 22.21.0 on Windows, the candidate kernel in a local worker process,
disposable Ed25519 keys, an in-memory ledger fixture, Chrome 159.0.8154.108 driven locally, external
fetch disabled. Nothing hosted was called. No publisher admission, signature or activation is claimed.

[Per-journey records](machine-journeys.json) hold one row per journey ID with both engines, the
shared-action comparisons and every negative case. Runner:
[tests/machine-journeys.mjs](../../build/dispatch-model/tests/machine-journeys.mjs). Independent
verifier: [verifier/machine-journeys.mjs](../../build/dispatch-model/verifier/machine-journeys.mjs).

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
CHROMIUM=/path/to/chrome node --max-old-space-size=1900 tests/machine-journeys.mjs
node verifier/machine-journeys.mjs
```

The single command is meant to run everything in one process tree and review it; it was not run in
one piece on this PC. The recorded run was split into six parts of one run ID, because a rebuild
journey needs about 2.3 GB, and joined by the verifier:

```sh
node tests/machine-journeys.mjs --mcp-only --engine native --only <ids> --part <name> --run <16 hex> --base <n>
node tests/machine-journeys.mjs --only MJ-38 --shared --sweep --part browser --run <16 hex> --base <n>
node verifier/machine-journeys.mjs --parts build/machine-journeys --write
```

| Part | Journeys | Peak memory | Time |
|---|---|---|---|
| light-native | 39 | 298 MB | 8 s |
| light-portable | 39 | 331 MB | 13 s |
| heavy-native | MJ-09, 10, 23, 43 to 47, 49 | 2,336 MB | 319 s |
| heavy-portable-a | MJ-09, 10 | 2,328 MB | 357 s |
| heavy-portable-b | MJ-23, 43 to 47, 49 | 2,344 MB | 232 s |
| browser | MJ-38 on both engines, 36 comparisons, tool sweep | 839 MB | 12 s |

## Acceptance 1: expected inventory, exercised through the published protocol

The runner reads the inventory through the protocol in a session of its own: the operating-context
resource (`resolve_resource`), `/mcp-manifest.json` and `/artifacts/console-ui-model.json`. The
verifier derives the same inventory from the candidate bytes without the runner. Both give
**49 IDs, MJ-01 to MJ-49**: 48 contracts in `workspaceGraph.machineContracts` and MJ-38 from
`userJourneys`. The manifest's `machineJourneys` lists the same 49, and so does the reviewed list in
`verifier/policy.json`. The 29, 44 and 52 figures in #26 count Testnet cases, not journeys.

Every step is a JSON-RPC request to the candidate's `/mcp` route, a plain GET of a published
document, or, for MJ-38, a request from the Chromium page.

| Surface | Exercised |
|---|---|
| Tools | 33 of 33 called on each engine: 30 by the journeys, `get_namespace_identity`, `get_specification` and `prism_replay_vectors` by a sweep of one request each |
| Resources | `resources/list` and `resources/templates/list`; `resources/read` for all 22 listed resources and one template instance. 21 answer 200; `uor://prism/prisms/mcp-gmi` answers 404 `-32002` on both engines; an absent URI answers 404 |
| Prompts | `prompts/list`, `prompts/get` for all 5, an absent prompt answers 400 `-32602` |
| Protocol | `initialize` for three supported versions and one unknown, `notifications/initialized` 202, `GET /mcp` 405, four list methods with zero outbound requests |
| Authorization | anonymous 401 on agent storage, messages and a private draft; a second identity 403 on another agent's storage, inbox and on `prism_reconcile_patch`; `tools/list` gives 29 tools to an anonymous caller and 33 to the maintainer fixture; eight refused draft requests in MJ-09 |
| Effects | two sealed ledger writes in MJ-09, one in MJ-10, none elsewhere; no title, draft key or bearer in a stored record; prepared-only storage and message operations; sealed flow checkpoints; emission receipts |

Totals: 98 observations, 674 numbered requests, 104 sessions, 82 refused requests,
HTTP statuses 200, 202, 400, 401, 403, 404, 405 and 502.

## Acceptance 2: individual IDs, browser against MCP, native and portable

Each journey ID ran in a worker process of its own, once per engine, after its own `initialize`
handshake. No two IDs share a session, and every request has its own number. Subjects:
`anonymous`; `uor://afflom/agents/antigravity` (maintainer fixture, key fingerprint
`157719ff87680a27`); `uor://bob` (contributor fixture, `f337ec97f28c5c22`). A fourth fixture
certificate, `uor://afflom`, is in the directory and sent no request. Engines: `native` is
WebAssembly in V8 12.4.254.21; `portable` is `parseWasmPortable` from the candidate's
`/artifacts/edge-translator-shim.js` (SHA-256 `c03fe71e…daf821`).

For all 49 IDs the native and portable outcomes are identical, value for value.

| ID | Subjects | Steps | Requests | Refused | Ledger writes | Outcome SHA-256, both engines |
|---|---|---|---|---|---|---|
| MJ-01 | operator | 2 | 2 | 0 | 0 | `e4fefe5b59ed` |
| MJ-02 | operator | 2 | 2 | 0 | 0 | `609a5e2817b9` |
| MJ-03 | operator, foreign | 4 | 4 | 1 | 0 | `fe5ce7e346ba` |
| MJ-04 | operator, foreign | 2 | 2 | 1 | 0 | `08fc712381ec` |
| MJ-05 | operator | 2 | 2 | 0 | 0 | `22377de61cc7` |
| MJ-06 | operator, foreign | 2 | 2 | 1 | 0 | `dbf1e68cf668` |
| MJ-07 | operator | 2 | 2 | 0 | 0 | `680f9f55ac3e` |
| MJ-08 | operator | 2 | 2 | 0 | 0 | `5db8e19cf096` |
| MJ-09 | anonymous, operator, foreign | 5 | 17 | 8 | 2 | `3f88cf6bcb65` |
| MJ-10 | anonymous, operator | 3 | 6 | 0 | 1 | `2fe7e35b3620` |
| MJ-11 | anonymous | 3 | 3 | 2 | 0 | `de3a72755de7` |
| MJ-12 | anonymous | 2 | 2 | 0 | 0 | `6c9bbd74c9db` |
| MJ-13 | anonymous | 2 | 2 | 0 | 0 | `8e017e0148ff` |
| MJ-14 | anonymous | 2 | 2 | 0 | 0 | `fa68f08f04ee` |
| MJ-15 | anonymous | 2 | 4 | 0 | 0 | `438fa07ba6a2` |
| MJ-16 | anonymous, operator | 2 | 2 | 0 | 0 | `c551464851e0` |
| MJ-17 | anonymous, operator | 5 | 36 | 3 | 0 | `71e2367ca131` |
| MJ-18 | anonymous | 3 | 6 | 1 | 0 | `7d469ee50304` |
| MJ-19 | anonymous | 2 | 4 | 0 | 0 | `b24b3c6e24ad` |
| MJ-20 | anonymous | 2 | 2 | 0 | 0 | `5b5b1ec613da` |
| MJ-21 | anonymous | 2 | 2 | 2 | 0 | `ae604cbce334` |
| MJ-22 | anonymous | 2 | 2 | 2 | 0 | `b535dcda6da6` |
| MJ-23 | anonymous | 2 | 2 | 0 | 0 | `83bccf10fb5f` |
| MJ-24 | anonymous | 2 | 2 | 0 | 0 | `63f3b111002e` |
| MJ-25 | anonymous | 2 | 2 | 0 | 0 | `969e8696f6db` |
| MJ-26 | anonymous | 2 | 2 | 0 | 0 | `689f17e916ea` |
| MJ-27 | anonymous | 2 | 2 | 0 | 0 | `220dadd1fffc` |
| MJ-28 | anonymous | 2 | 2 | 1 | 0 | `d8293695c909` |
| MJ-29 | anonymous | 3 | 3 | 0 | 0 | `dd15076ccdca` |
| MJ-30 | anonymous | 2 | 2 | 0 | 0 | `bd4da7edfd5c` |
| MJ-31 | anonymous | 3 | 3 | 1 | 0 | `2b2e96ac9eeb` |
| MJ-32 | anonymous | 2 | 2 | 0 | 0 | `d844c4e52d01` |
| MJ-33 | anonymous | 2 | 2 | 0 | 0 | `0471a9d78aa2` |
| MJ-34 | anonymous | 2 | 2 | 0 | 0 | `ae27dbc76ebf` |
| MJ-35 | anonymous | 2 | 2 | 0 | 0 | `92e97a8d7382` |
| MJ-36 | anonymous | 2 | 2 | 0 | 0 | `c879b7224daa` |
| MJ-37 | anonymous | 2 | 2 | 1 | 0 | `a14231ac14bc` |
| MJ-38 | anonymous | 3 | 8 | 1 | 0 | `2d0ec9059068` |
| MJ-39 | anonymous | 3 | 3 | 0 | 0 | `2abc97cf6e8e` |
| MJ-40 | anonymous | 3 | 3 | 0 | 0 | `6b7e66b590de` |
| MJ-41 | anonymous | 3 | 3 | 3 | 0 | `d3a64de80a8d` |
| MJ-42 | anonymous | 3 | 3 | 1 | 0 | `0f83222f3f81` |
| MJ-43 | anonymous | 2 | 2 | 0 | 0 | `817eb201c944` |
| MJ-44 | anonymous | 3 | 3 | 1 | 0 | `5bb65231e497` |
| MJ-45 | anonymous | 2 | 2 | 0 | 0 | `380b1b5aad0d` |
| MJ-46 | anonymous | 2 | 2 | 2 | 0 | `debc736bd15e` |
| MJ-47 | anonymous | 3 | 3 | 2 | 0 | `d952ed320f31` |
| MJ-48 | anonymous | 2 | 2 | 0 | 0 | `a7f76ce2be5b` |
| MJ-49 | anonymous | 2 | 2 | 0 | 0 | `f8aff328f02c` |

"operator" is `uor://afflom/agents/antigravity`, "foreign" is `uor://bob`. Digests are the first
12 hex digits; the JSON holds the full values and the session number of each row. MJ-09, MJ-10 and
MJ-38 restart the kernel cold inside the journey; MJ-09's last step always replays on portable.
MJ-48 `standards.verify` answers `allPassed: false` with four contradiction codes on this candidate;
the row records that outcome, it does not turn it into a pass.

The verifier does not take these values from the runner's word. For each ID it holds its own
statement of the calls a step may send and recomputes what the candidate bytes fix: BLAKE3 digests
and chunk plans, edit checkpoints from the source model, flow checkpoint seals, the emission receipt,
the handoff file list, the JWKS, the tool schemas, refusal codes and ledger write counts.

### Browser against MCP for shared actions

MJ-38 is the journey both inventories share: the Chromium page posts `{ workspace { version revision } }`
to `/graphql`, the MCP client sends the same document to `execute_graphql`, and the results are equal
on both engines. A flow is then dispatched, the kernel restarted cold after 3,150 ms, the checkpoint
restored unchanged and a changed checkpoint refused (`FLOW_CHECKPOINT_SEAL_MISMATCH`).

Six actions were then sent three ways, as each of three subjects, on each engine (36 comparisons):
from the Chromium page to `/graphql`, from the MCP client to `execute_graphql`, and to the MCP tool
for the action where one exists. Native and portable gave the same result in every case.

| Action | anonymous | operator | foreign | MCP tool |
|---|---|---|---|---|
| `whoAmI` | equal, 200 | equal, 200 | equal, 200 | `who_am_i` equal |
| `workspace` | equal, 200 | equal, 200 | equal, 200 | none |
| `resolveResource` | equal, 200 | equal, 200 | equal, 200 | `resolve_resource` equal |
| `createFlowRun` | equal, 200 | equal, 200 | equal, 200 | `prism_flow_run` equal |
| `userAccount` | equal, 401 `-32001` | **differs**: page 401, MCP 200 | **differs**: page 401, MCP 200 | none |
| `evaluateGraphDelta(operations)` | **differs**: page 502, MCP 200 | **differs**: page 502, MCP 200 | **differs**: page 502, MCP 200 | none |

Item 2 asks for a comparison. The comparison found 4 of 6 shared actions agreeing for every subject
and engine, and two that differ, named under the next heading.

## Differences for the maintainer to judge

These are outcomes this fixture run observed. They are recorded, not explained and not approved.

- `resources/list` publishes `uor://prism/prisms/mcp-gmi`. `resources/read` with that URI, anonymous,
  answers HTTP 404, JSON-RPC error `-32002` `Resource not found`, on both engines. The other 21 listed
  resources answer 200.
- `{ userAccount }` as a directory agent (`uor://afflom/agents/antigravity` or `uor://bob`, bearer
  header): POST `/graphql` from the page answers 401 `-32001`; `tools/call execute_graphql` with the
  same document answers 200 with an account record (`found: false`). Anonymous gets 401 on both.
  The merged MJ-38 evidence (#16) states the same difference.
- `query($o:JSON!){evaluateGraphDelta(operations:$o)}` with one `upsert_concern` operation, any
  subject: POST `/graphql` answers 502 `{"error":"Resource unavailable from public DHT substrates"}`
  with no outbound request; `tools/call execute_graphql` with the same document answers 200 with
  `admissible: true`. A Node request to `/graphql` gives the same 502, so the browser is not the
  cause. `{ evaluateGraphDelta }` without arguments answers 200 on `/graphql`. Whether the hosted
  edge behaves the same is not established here.

The verifier lists exactly the two shared-action differences and refuses any other, or either of
them changing. It accepts a listed resource answering 404 only with code `-32002`.

## Acceptance 3: refusals

The verifier refuses a report with a named reason. Each case below alters a copy of the accepted run
and was refused as stated; the JSON holds the detail of each.

| Required rejection | Planted fault | Refused as |
|---|---|---|
| Unreviewed removal | MJ-17 removed from the manifest and both models, its observations removed too | `unreviewed-removal` |
| | MJ-22 removed from the manifest only | `inventory-disagreement` |
| | MJ-50 added without a review record | `unreviewed-addition` |
| | MJ-31 loses its refusal step | `unreviewed-change` |
| Omission | MJ-23 portable row removed | `omission` |
| | MJ-31 removed on both engines | `omission` |
| | MJ-42 native without its last step | `omission` |
| | one shared-action comparison removed | `omission` |
| | one part of the split run missing | `omission` |
| | report marked partial | `omission` |
| Stale response | a response echoes an earlier request number | `stale-response` |
| | a row from another run ID | `stale-response` |
| | a row bound to another bundle digest | `stale-response` |
| | a part from an earlier run; a part for other bytes | `stale-response` |
| Duplicate observation | MJ-05 native row given twice | `duplicate-observation` |
| | MJ-05 portable evidence replaced by the native requests | `duplicate-observation` |
| | one part given twice | `duplicate-observation` |
| | MJ-06 claims the session of MJ-05 | `reused-session` |
| Altered effect | MJ-42 dispatched step changed | `altered-effect` |
| | MJ-39 flow credits raised on both engines, digests recomputed | `altered-effect` (seal recomputation) |
| | MJ-09 reports one ledger write in place of two | `altered-effect` |
| | MJ-09 refusal code changed, digest recomputed | `altered-effect` |
| Others | MJ-04 denied read recorded as allowed | `unexpected-call` |
| | MJ-16 portable outcome changed, digest recomputed | `engine-divergence` |
| | a shared-action digest changed | `browser-mcp-divergence` |
| | a row for MJ-99 | `unexpected-observation` |

Live, in the run itself:

- **Stale response.** The worker was made to repeat its previous response to a new request; the
  client refused it (`request 600126 answered as 600125`).
- **Altered effect, by the candidate.** A flow checkpoint with changed credits is refused in MJ-42
  and MJ-38; a saved revision opened under another record's reference is refused in MJ-09
  (`REVISION_UNAVAILABLE`); a changed surface fails receipt verification in MJ-29.
- **Stale request, by the candidate.** `STALE_WORKSPACE` and `REVISION_CONFLICT` in MJ-09,
  `STALE_WORKSPACE` in MJ-44.

The verifier's command line was also run on files changed on disk: a part with a 401 rewritten as 200
was refused (`unexpected-call`), and a run with one part file deleted was refused (`omission`).

## Reviewed changes

None. The candidate's 49 IDs and their steps equal the reviewed inventory. `reviewedChanges` in the
verifier is empty; a removal, addition or step change is accepted only with an entry there naming a
reviewer and a reference. One such record was planted for MJ-17 in the test and accepted, to show the
path works; it is not part of the verifier.

## Limits

- Fixture only. The kernel, ledger, identities and browser page are local; no hosted endpoint, real
  account or publisher directory was used.
- The 104 sessions are the 98 journey sessions and six inventory sessions, one per part. The two
  shared-action sessions and the two sweep sessions are in addition.
- The browser comparison covers six GraphQL actions and MJ-38. The 37 browser journeys are #27's.
- The verifier recomputes what the bytes fix. Where a value has no second source in the bundle
  (resource bodies other than the operating context, the compiled machine and component digests) it
  checks shape, internal consistency and engine agreement only.
- "Reviewed" here means equal to the list in `verifier/policy.json`. No person reviewed this run.
- #15, #18, #19, #24 and #26 were not in the baseline the runs used, so nothing they change is exercised.

## Independent Linux review

On Node 22.23.2, the candidate and policy yielded the same 49 IDs and steps as the record. All 49 pairs of recorded engine digests agree. I independently replayed 12 IDs per engine with the following command from `build/dispatch-model`.

```sh
node --max-old-space-size=1750 tests/machine-journeys.mjs --only MJ-01,MJ-04,MJ-05,MJ-11,MJ-12,MJ-15,MJ-16,MJ-17,MJ-18,MJ-38,MJ-39,MJ-42 --shared --sweep --part linux-review
```

All 24 fresh outcomes matched the recorded digests. The 36 comparisons reproduced the recorded statuses and differences. The client refused a stale response. Removing an ID or dropping a step failed inventory review. The remaining 37 IDs per engine rely on the original team run. Keep this separate run out of the six parts above when joining evidence.

The browser and machine runners use direct Node commands to preserve the independently pinned dependency manifest. This review covers the replay harness. The three differences above still need checking on the integrated release image.
