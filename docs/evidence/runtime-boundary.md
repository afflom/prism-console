# Runtime boundary evidence (PR #1)

Work branch: `migration/runtime-boundary`. Base revision: `f2e245c6d75dc984fed267ac427695a599b8059d`.
Candidate produced by the contributor build: `build/dispatch-model/build/handoff-files-child.json`,
SHA-256 `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`
(seed `41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d` plus the four baseline model edits).

Environment: Node.js 22.23.4, local fixture build with external fetch disabled and locked verifier
dependencies. **This is a fixture run, not a publisher environment.** No publisher admission,
signature, or deployment is claimed.

## Reproduce

From the repository root:

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/handoff-files-child.json
node --max-old-space-size=1900 tests/runtime-boundary-review.mjs
```

The review test independently rebuilds the kernel and component from the declared models using the
verifier's own WAT printer and digest-pinned wasm-tools assembler, and repeats the negative controls
below. The versioned interface is also checked in as [`runtime-interface.v1.json`](runtime-interface.v1.json).

## Acceptance 1 — inherited functions and nested callbacks

Recount on the child distribution:

- Kernel interface: **31 imports, 18 exports** (including memory), 4 globals, 269 memory pages.
- Wasm functions: **830 generated**, **0 inherited implementation bodies**. Recorded derive kinds:
  736 projections, 79 spans, 6 lexicons, 5 vector predicates, 1 vocabulary, 1 control plane,
  1 generic UML machine, 1 transport part-byte accessor.
- JavaScript functions in the two driver modules: **757 library or mixed functions** (manager 566:
  564 library + 2 mixed; edge 191: 190 library + 1 mixed), plus 124 model-derived functions.
  Nested callbacks are attributed to their enclosing top-level entry and counted individually.

Reachability from the three compiler entry points (declared dependencies plus references in the
service models; `compiler.publish` additionally reaches `compiler.handoff`,
`compiler.privateRequest`, `compiler.previewReceipt`, `compiler.receiptValues`, and
`compiler.record.DraftArguments` beyond its declared dependency list):

- `compiler.programStep` → 2 services: `compiler.planeInstruction`, `compiler.programStep`
- `compiler.emitAction` → 29 services: `compiler.actionConstraints`, `compiler.actionInstruction`, `compiler.actionPolicy`, `compiler.actionSelection`, `compiler.archiveProgram`, `compiler.archiveRecord`, `compiler.byteSequence`, `compiler.emitAction`, `compiler.emitProgram`, `compiler.formProgram`, `compiler.grammar`, `compiler.guestBytes`, `compiler.guestModule`, `compiler.guestOperator`, `compiler.guestProgram`, `compiler.language`, `compiler.markupProgram`, `compiler.mediaBlock`, `compiler.mediaProgram`, `compiler.member`, `compiler.midiProgram`, `compiler.planeInstruction`, `compiler.pngProgram`, `compiler.programStep`, `compiler.sample`, `compiler.treeProgram`, `compiler.validKey`, `compiler.waveProgram`, `compiler.words`
- `compiler.publish` → 20 services: `compiler.assetBody`, `compiler.assetDocuments`, `compiler.discoveryDocuments`, `compiler.handoff`, `compiler.manifestDocuments`, `compiler.outputs`, `compiler.part`, `compiler.previewReceipt`, `compiler.privateRequest`, `compiler.publish`, `compiler.reader.EncodedAsset`, `compiler.reader.TextAsset`, `compiler.receiptValues`, `compiler.record.BuildLineage`, `compiler.record.DraftArguments`, `compiler.reviewSubject`, `release.approval`, `release.nextMinor`, `release.promotion`, `statement.type`


No inherited Wasm function is reachable from these roots. The remaining non-model work is the
JavaScript callback inventory. **24 of 40 responsibility entries (610 callbacks)** carry
application decisions identified for migration into editable models; the other 16 entries
(147 callbacks) are generic host/display/transport/storage/crypto operations.

| Entry | Responsibility | Callbacks (library/mixed) | Class | Model target |
|---|---|---:|---|---|
| `cfgEl` | browser configuration | 2 (2/0) | generic-host | — |
| `UOR_TE` | encoding and integrity | 12 (12/0) | generic-host | — |
| `el` | DOM and byte access | 5 (5/0) | generic-display | — |
| `openCustodyDb` | private custody storage | 18 (18/0) | generic-storage | — |
| `ROLES` | profile and local preferences | 19 (19/0) | model-target | profile and delegation models (#10, #13, #14) |
| `buildBearer` | identity signing | 2 (2/0) | generic-crypto | — |
| `mcpCall` | MCP and GraphQL transport | 5 (5/0) | generic-transport | — |
| `pushNotification` | routing and display | 20 (20/0) | generic-display | — |
| `renderHome` | home and personal workspace | 27 (27/0) | model-target | home and workspace view model (#2) |
| `APP_STREAM_TYPES` | media and discovery | 16 (16/0) | model-target | media and discovery models (#2, #3) |
| `renderBrowserSurface` | application rendering and execution | 18 (18/0) | model-target | application render and receipt models (#2, #23) |
| `ensureLocalCustodyKey` | release, namespace and signature workflows | 54 (54/0) | model-target | release and account statement models (#4, #10) |
| `loadPlatformData` | platform discovery and schema editor | 12 (12/0) | model-target | platform discovery and schema models (#2, #5) |
| `rebuildWorkspace` | compilation and model authoring | 61 (61/0) | model-target | compiler authoring models (#5, #6) |
| `requireMatch` | release handoff and staging | 45 (45/0) | model-target | release handoff models (#4, #29, #30) |
| `runCrossOsUserInteropCheck` | identity and onboarding | 29 (29/0) | model-target | identity projection models (#21) |
| `delegationResults` | delegation and account management | 41 (41/0) | model-target | delegation and membership models (#13, #14) |
| `measureContrast` | diagnostics | 17 (17/0) | generic-display | — |
| `localPasskey` | passkey operations | 10 (10/0) | generic-crypto | passkey ceremony contract (#12) |
| `recordAccountAction` | journey observations and handoff | 57 (57/0) | model-target | journey observation models (#27) |
| `browserSamples` | browser probes and Testnet | 48 (48/0) | model-target | Testnet result models (#26) |
| `roleLabel` | interaction routing and row actions | 43 (41/2) | model-target | interaction and row-action models (#2, #24) |
| `verifyEmissionBeforeRender` | surface emission and flow | 5 (5/0) | model-target | emission and flow models (#24, #26) |
| `IPNS_FALLBACK` | edge configuration | 0 (0/0) | generic-host | — |
| `cancelBody` | network timeout | 3 (3/0) | generic-transport | — |
| `B3_IV` | encoding and integrity | 17 (17/0) | generic-crypto | — |
| `parseWasmPortable` | portable Wasm evaluator | 17 (17/0) | generic-host | — |
| `queryDohTxt` | DNS, IPNS and content retrieval | 13 (13/0) | generic-transport | — |
| `compileKernel` | engine selection | 2 (2/0) | generic-host | engine selection policy (#1, #6) |
| `rekorPostJson` | ledger and bundle verification | 7 (7/0) | model-target | ledger verification models (#4, #29) |
| `DELEGATION_LEDGER_SUFFIX` | release selection and retrieval | 12 (12/0) | model-target | release selection models (#4, #30) |
| `createHostEnv` | host imports | 4 (3/1) | generic-host | — |
| `PRIVATE_DIRECTORY` | publisher directory and grants | 7 (7/0) | model-target | publisher directory and grant models (#9, #14) |
| `ISSUER` | identity provider and consent | 54 (54/0) | model-target | issuer and consent models (#9, #12) |
| `signDraftContent` | private draft signing | 2 (2/0) | model-target | release statement models (#4, #29) |
| `INTEROP` | identity projections | 9 (9/0) | model-target | identity projection models (#21) |
| `execEffect` | effect dispatch | 4 (4/0) | model-target | edge effect dispatch models (#3, #24) |
| `serveGraphPreview` | graph, machine and flow execution | 24 (24/0) | model-target | graph, machine and flow models (#2, #16) |
| `runKernelRequest` | kernel request handling | 11 (11/0) | model-target | edge request and response models (#3) |
| `renderBootstrapAnchorHtml` | bootstrap rendering | 5 (5/0) | model-target | bootstrap render model (#2) |


## Acceptance 2 — versioned interpreter, writer, memory and host interface

The versioned document is `prism.runtime.interface.v1` in
[`runtime-interface.v1.json`](runtime-interface.v1.json), with interface SHA-256
`528c59126408d485207f5fa957651ac90abf9a80ead9d25ec551e979ea20d507`.

- **Interpreter** — `compiler.expandPlan`, action `expandPlan`, slot 455, kinds `ppvp`, sealed
  closed vocabulary (42 instruction tags), 0 instruction passthrough, body SHA-256
  `3a77406c75c630957df91d529e4142fac0ce6af2b91f2cfd0cda7f8cccdd2c3e`, approved layout
  `346cf3f85cdbb4a155f66d00acc26337244a2d0accf8203a48a55e2680af1b8c`.
- **Byte writer / sealed assembly actions** — 10 sealed writer/assembly actions (plus the
  separate `workspace.apply` sealed action):

- `compiler.assembleImage` (slot 559, kinds `pvvvvvv`, body `827d774ad2def0c1b135c06e1891ce76e00e4e85b6340efce42e887d48e79d17`, layout `496085c86437ce05d588b781e127a882079eb4333032c8177fee6e10fa34e876`)
- `compiler.componentSection` (slot 519, kinds `ppv`, body `4ccd22a0191aad22f8ec968de0568e97936483158367b4b0b491f91630a19c3e`, layout `a764fa48146403896db3b80dca678b01feaf4a8aad692240c1ad2dcb485da6bc`)
- `compiler.countOperand` (slot 533, kinds `ppi`, body `d350d6351c85401c6de3b1b4cdb3be50b002965fb3e1769082190309b9306b4b`, layout `70e3fac168a34d56270cf65fa49abf3a2647c495f5ea4690c98ba8ecc92b3d3b`)
- `compiler.decimalHigh` (slot 594, kinds `iii`, body `186f05c7d484b45a58cfddafd72bce3f7ae5a5ce922c3cc6761032cff266c81a`, layout `e4b68034a5fc70ba7048064871f42e96703b1eba77737b8644c871d310e57709`)
- `compiler.findOctet` (slot 495, kinds `pipi`, body `1ee04e484c9a2c8038c731c1870a7e42c2f4819b144ebade494fb1e3c5880efe`, layout `dcded0b83292272843b4cab7caef13a72bcb62f7032fdf65c3c07b431ae42400`)
- `compiler.hexOperand` (slot 535, kinds `ppi`, body `e0b119e174dd66f616683a38f3a656324c75b0e0254662f6f318712872bc8662`, layout `867b51dda28e4e572f0bc82e42fbc141b2c8e1c0b01f4ba1a3bc9d336763750e`)
- `compiler.nextField` (slot 532, kinds `pp`, body `f5b39653f005ca5bf3d286e5458e0f5c2d8dee19e46fea7ce513dfe85c2568f4`, layout `e4b823bf13059b3a5bc9c9d9e29fa76a129dede95da03ba21548ccbcaf89349f`)
- `compiler.signedOperand` (slot 534, kinds `ppi`, body `be228d86e62278f6bc2100f94e0c95d83cdda2b20ddb0cb32c768f2edee9e64c`, layout `c2daddde28d6e47301eb3bc418945ad2ea6571203a31ee2385fe6dc23383a35f`)
- `compiler.validateText` (slot 501, kinds `ppi`, body `1080c69f288b4cc62aef0e9b36796bb14fed87cb679627303b81d3bab25fbf51`, layout `28ad01e3450fb34d762a0f74e981428eb8fe6f120b823d6bd87e925b0a6e94aa`)
- `compiler.writeTypes` (slot 531, kinds `ppvi`, body `d324a5aab9a111d4ac5bf3d08402cf06847e7721ce8eb06409cb2c8a74ea3e79`, layout `3dbca3f82cf0151217d06735b68be11ba114e6ec912c094e63447d078fd57c5d`)


- **Memory layout** — The emitted module has 269 pages (17,629,184 bytes), four mutable i32
  globals initialized to `[65536,1048576,2097152,0]`, 148 typed context cells and 5,680 active
  data segments. The verifier reads sections 5, 6 and 11, applies the segments in order and
  compares the resulting memory with a fresh native instance before any application call.
  The initial memory SHA-256 is `0bac2e4cb3265a0529447e8c444ec962aa238c3d15acd2c60c46609cc41056e9`.
  The library template starts at 242 pages with three globals and nine data segments. Its
  original interface digest and segment offsets remain available under `memory.template`.
  The ABI digest binds signatures, exported memory size, globals and context cells. The data
  section and initialized memory have separate digests.
- **Imports** — 31 `uor_host` signatures (`str_to_mem`, `val_len`, `str_slice`, ..., `now_sec`).
  **Exports** — 18: memory, 5 vector predicates, `edge_init`, `edge_step`, `workspace_transition`,
  `workspace_part_bytes`, `draft_entry`, `workspace_preview`, `workspace_dispatch`,
  `workspace_flow`, `identity_claims`, `oauth_session`, `oauth_permits`, `workspace_permit` and the
  other exports listed in the interface JSON.
- **Allowed driver effects** — DOM/display, window/navigator, localStorage, IndexedDB/custody,
  CacheStorage, `fetch` (service worker and edge host policy), WebCrypto, WebAssembly, timers,
  history/hash routing and clipboard. Kernel host imports remain pure; `now_sec` is the only
  declared time import. Effect counts per module are in the interface JSON.
- **Proposed implementation pins** — ADR 0057 requires closure and frozen-evaluator synthesis.
  The publisher record at `uor://uor/adrs/adr-0057-pure-kappa-total-stack-and-oauth-cimd-closure`
  does not enumerate the concrete pins. Publisher approval remains unconfirmed.
  The fixture's `proposedImplementations` include the sealed
  interpreter, each sealed writer/assembly action with its slot/body/layout digest, the component
  adapter contract `wasi:cli/run@0.2.0`, the fixed 31-import/18-export host interface, and the
  independent assembler `wasm-tools@1.258.0` (wasm32-wasip1) with SHA-256
  `d026a5725b9ce99ac0c3a5540830f49ced20394d1972acc72f6c886472ca85e5`. Non-sealed model actions
  and all 757 JavaScript library/mixed callbacks fall outside the proposed frozen interpreter. `inPrismRuntimeComplete` and `graphicalAuthoringOnly` remain `false`
  in this development declaration; no publisher acceptance is asserted.

## Acceptance 3 — independent reviewer reproduction and negative results

Run `node --max-old-space-size=1900 tests/runtime-boundary-review.mjs`:

- Independent kernel rebuild from the reviewed seed and four model edits:
  **830 functions, 81 transitions, 42 assets**, byte-identical (`verifyFormDistribution`).
- Independent component rebuild: `blake3:0ad9966d04f3f715a5d01720b66ddd9483c222fe0ebf2121aa135d7507cc626c`,
  **1,662,185 bytes**, matching `manifest.machineComponent` and kernel SHA-256
  `e60b1251eb3fd632fb8f0bcc54691e4217d5228b8e94ba9f4c8d6f3cbc60896c` (1,659,905 bytes).
- Negative controls detected and rejected:
  - changed import name → the emitted import check rejects the template and component bytes differ;
  - changed transport part layout → component bytes differ;
  - shifted context cell → cell digest changes, and a mismatched global fails comparison with the emitted module;
  - substituted assembler binary → `Unrecognized independent assembler` from digest-pinned
    `loadFrozenAssembler`.

Limits: this run proves the development fixture boundary only. The publisher directory,
hosted Testnet admission and final release evidence remain separate work items (#9, #31–#34, #35–#38).
