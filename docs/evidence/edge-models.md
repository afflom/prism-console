# Edge routing and response policy evidence (PR #3)

Work branch: `migration/edge-models`. Base revision: `f2e245c6d75dc984fed267ac427695a599b8059d`.
Fixture candidate: `build/dispatch-model/build/handoff-files-child.json`,
SHA-256 `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`
(kernel SHA-256 `e60b1251eb3fd632fb8f0bcc54691e4217d5228b8e94ba9f4c8d6f3cbc60896c`).

Environment: Node.js 22.23.4, local fixture build with external fetch disabled. This is a fixture run;
no publisher admission, signature or activation is claimed.

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/handoff-files-child.json
node --max-old-space-size=1900 tests/edge-models-review.mjs
```

The review test exercises the child distribution on both native and portable engines, applies a model
revision through MCP, serves it over HTTP, and compares against the independent reconstruction.

## Acceptance 1 — edge decision inventory against the host interface

- Emitted host interface: **31 imports, 18 exports**, 269 memory pages, interface SHA-256
  `528c59126408d485207f5fa957651ac90abf9a80ead9d25ec551e979ea20d507`. Host imports remain pure;
  no network, storage or DOM calls are permitted from kernel code.
- Edge module `/artifacts/edge-translator-shim.js` (SHA-256
  `c03fe71e49ee801c95d60dedfdb28c1537e7a7228a68ac4b803d4a214ddaf821`): **191 library or mixed
  callbacks** (190 library, 1 mixed) in 17 top-level entries. Driver effect occurrences: DOM 16,
  IndexedDB/custody 3, fetch 4, WebCrypto 18, timers 3; no localStorage, CacheStorage, Worker,
  EventSource, history routing or clipboard use in this module.
- Ten edge entries (135 callbacks) are identified as application decisions to move into models:
  `DELEGATION_LEDGER_SUFFIX` (12), `ISSUER` (54), `INTEROP` (9), `PRIVATE_DIRECTORY` (7),
  `execEffect` (4), `rekorPostJson` (7), `renderBootstrapAnchorHtml` (5), `runKernelRequest` (11),
  `serveGraphPreview` (24), `signDraftContent` (2). Seven generic entries (56 callbacks) remain
  transport/storage/display/crypto adapters: `IPNS_FALLBACK`, `cancelBody`, `B3_IV`,
  `compileKernel`, `createHostEnv`, `parseWasmPortable`, `queryDohTxt`.
- Edge decision services: **155** model-backed services indexed by prefix — `request.` 2, `edge.` 4,
  `gateway.` 6, `mcp.` 16, `response.` 46, `http.` 7, `ingress.` 7, `oauth.` 16, `access.` 10,
  `capability.` 4, `resource.` 4, `graphql.` 22, `rpc.` 11. 95 retain reviewed layout pins; 60
  (including `request.route`, `mcp.gateway`, `rpc.success`, `http.sessionHeaders`) are editable
  control-plane services.
- Model examples executed on both engines: **72 gateway checks** (status histogram 200×28, 400×3,
  401×1, 403×1, 404×6, response-less transitions 33; error codes −32602×3, −32002×1, −32003×1,
  −32004×3, −32601×2, −32001×1; reader roles none/viewer/contributor/operator/maintainer/unknown),
  **54 response-route checks** (status 200×45, 403×1, 404×2, 406×1, 5 effect-only; codes
  `not_found`×2, `UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN`×1, `UNSUPPORTED_MEDIA_TYPE`×1; routes
  0×50, 1–4 once each; modes 0×49, 38×1, 64×4; strict 1×2), and **48 resource-scope visibility
  cases** from `verifier/response.mjs` (owner, unrelated account, agent, public/system resources,
  base64 and escaped JSON keys).

## Acceptance 2 — route and response policy revision observed over HTTP and MCP

Applied through MCP `prism_compile` (`rebuild_workspace`, view `bundle`) on the child fixture:

1. `{op:'setRoute', control:'home-open-explorer-btn', value:'testnet'}`
2. `{op:'setProjection', service:'request.route', path:['$branch',1,'effect','status'], value:200}`
3. `{op:'setProjection', service:'request.route', path:['$branch',2,'$branch',2,'$branch',2,
   '$branch',2,'$branch',2,'effect','path','$branch',1], value:'/mcp-manifest.json'}`
4. `{op:'setProjection', service:'mcp.gateway', path:['status'], value:201}`

Checkpoint operations equal all four edits; `generated: true`. Revised source
`blake3:4c602517dbee8ba33377084adeec10b48a8e7e72f0da8b71e908e20673b10257`,
kernel SHA-256 `3675095a4a09f96e8883dac00567e699ef7b064f2a9ee03292454b2022a8be01`.

| Observation | Baseline child | Revised child |
|---|---|---|
| HTTP `GET /` | HTML front page | 200, exact `/mcp-manifest.json` asset bytes (113,403 bytes) |
| HTTP `OPTIONS /manager-app.js` | 204 | **200** (revised response policy) |
| HTTP `GET /manager-app.js` | 326,794 bytes route `explorer` | 326,793 bytes, route binding `home-open-explorer-btn → testnet` |
| MCP `tools/call execute_graphql { consoleSchema }` | HTTP 200, structuredContent | HTTP **201**, identical structuredContent |
| MCP `prism_inspect_artifact /mcp-manifest.json` | — | content equals HTTP `GET /` bytes |
| MCP `prism_inspect_artifact /manager-app.js` | — | content equals HTTP `GET /manager-app.js` bytes |
| MCP `prism_compile rebuild_workspace` view `model` | — | `request.route` status 200, asset target `/mcp-manifest.json`, `mcp.gateway` status 201, UI interaction route `testnet` |

Transport traces were recorded through `host.runKernelRequest` (POST `/mcp` JSON-RPC for the MCP
observations and direct HTTP requests for the edge observations). The same model decisions appear
in the served HTTP bytes, the MCP responses, and the MCP model readback.

## Acceptance 3 — refusal before effects and independent adapter derivation

For each refusal the harness checks external fetches, cache set/delete/clear calls,
transactional puts/deletes, draft signing and WebCrypto signing. It instruments call sites in a
disposable copy of the edge module. A deliberate cache write must trip the probe before any
refusal case runs. All eight cases returned the expected status without a recorded attempt.

| Request | Status | JSON-RPC / boundary code |
|---|---:|---|
| Malformed JSON-RPC body `{` | 400 | −32700 Parse error |
| `resources/read` with missing URI | 400 | −32602 |
| `unknown/method` MCP method | 404 | −32601 |
| `tools/call` unknown tool | 404 | −32601 |
| `execute_graphql` mutation `publishIpnsRecord` without authority | 401 | −32001 |
| anonymous read of `uor://sample/agents/other/storage` | 401 | −32001 (403 in directory-scoped gateway fixture) |
| `resources/read` missing `file` | 404 | −32002 |
| `resources/subscribe` with malformed params | 400 | −32602 |

Gateway model checks separately exercise authenticated directory contexts returning 403 for
cross-user private discovery (resource scope) and 401 authentication-required behavior.

Independent regeneration: `verifyFormDistribution` reconstructed all **830 functions, 81 transitions
and 42 assets** from the reviewed seed and four baseline model edits, matching the child byte for
byte, including the edge adapter asset and component. `reviewAdapters` attributes
`/artifacts/edge-translator-shim.js` (SHA-256 `c03fe71e…`) to its library, driver-model and policy
inputs. Three negative controls were rejected: an appended edge byte, reordered edge host pieces,
and a changed UI route model.

Limits: fixture-only evidence. Publisher-backed directory, hosted Testnet admission and final
release evidence remain separate work items (#9, #31–#38).
