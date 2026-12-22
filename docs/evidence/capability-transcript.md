# Prove all advertised capabilities and issue the Rank 27 transcript (PR #33)

Work branch: `migration/capability-transcript`. Branch base: `ea5750f`.
Candidate: `build/dispatch-model/build/handoff-files-child.json`, SHA-256
`197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`
(kernel SHA-256 `e60b1251eb3fd632fb8f0bcc54691e4217d5228b8e94ba9f4c8d6f3cbc60896c`,
version `1.52.0`, admission kernel `7.9.0`).

Environment: Node.js 22.23.4, native and portable Wasm engines,
`@modelcontextprotocol/sdk` 1.32.2, and isolated fixture metadata/storage. **This is a fixture run
with an additional read-only observation of the public hosted endpoint; it is not a hosted
deployment, signature or full candidate admission.** No credentials, tokens, private drafts or
contact data are recorded.

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
node --max-old-space-size=1900 tests/capability-transcript-review.mjs
node --max-old-space-size=1900 tests/capability-hosted.mjs            # read-only re-observation
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/handoff-files-child.json
```

`first-build.mjs` keeps the child SHA-256 `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`;
staging passes 86 native and 86 portable checks. The review test writes
`build/capability-transcript-report.json` and `build/capability-conformance-transcript.json`;
the issued transcript is also saved as [`capability-conformance-transcript.json`](capability-conformance-transcript.json).

## Rule revision and exact definitions

- Exact check definitions are extracted from the candidate's served model
  `/artifacts/prism-workspace-source.json` → `runtime.services["protocol.replay"]` (the literal
  `checks` array), not from a hard-coded list. It yields the 11 checks below; their canonical rule
  AST digest is `blake3:949835786b1576d80eb01609fd361b2f4962e21bd01b26103b59d7bdf5804029`.
- Rule table revision: kappa `blake3:3043278960aed40dd5333c459c05722dda141f49cfea6162d3ba13baf4467e9a`,
  42 ranks (`uorc-rule-table-v1.json` metadata evaluator `uor.prism-7ops.v1`; served runtime
  capability evaluator `uor.prism-kappa.v2`).
- Advertised capability sets are derived from the candidate's `/artifacts/oauth-protocol-model.json`,
  `/artifacts/edge-kernel-manifest.json`, `/mcp-manifest.json`, `/artifacts/runtime-capabilities.json`
  and the `oauth.permits` model: 2 grant types, 2 auth methods, 4 scopes, 8 discovery endpoints and
  19 MCP methods (11 protocol methods from `oauth.permits` + 8 capability-bearing tools mapped from
  the advertised runtime-capability flags).

## Acceptance 1 — all 11 checks, positive and negative cases on both engines

`tests/capability-transcript-review.mjs` executes 15 replay cases (1 candidate-positive, 1
in-memory completed-runtime positive fixture, 13 negative cases) through both MCP
(`prism_replay_vectors`) and GraphQL (`replayPrismVectors`) on both native and portable engines.
Both transports and both engines agree exactly in every case. Each negative case mutates only the
candidate fixture in memory; the default bundle is never changed.

| Check | Exact rule digest | Positive | Negative observation |
|---|---|---|---|
| `client.document` | `blake3:81382dde76d6a19c25acc75fa6fc11b3278cbe0c8b1c2e0f21588a76e15660be` | pass | missing metadata, invalid identifier and secret fixture refused |
| `client.loopback` | `blake3:fa5542676c12cb67d0c648fdde258584d95d045c3ee3cf0616cf072057b0bc4b` | pass | OAuth authorize loopback 200; `http://localhost.other.invalid/` refused 400 `invalid_redirect_uri` |
| `client.secret` | `blake3:7a0e35f64fc18f004323758056263fb1118b96fbd73383aaf97bc252e2b5562a` | pass | CIMD metadata with `client_secret` refused 400 `invalid_client_metadata` |
| `resource.origin` | `blake3:8e931745b636944ba8867c6eab34f5ad27cb5d4b8056d0de1cf4276cf6cf664f` | pass | canonical trailing slash 200; `https://evil.example/mcp` refused 400 `invalid_target` |
| `issuer.binding` | `blake3:aa328a5dc557d2baea4af426f23e8f102dc85fe807069b009bfd0d7f167ad617` | pass | issuer-mismatch replay case and missing protocol model fail `issuer.binding` |
| `runtime.accepted` | `blake3:26710850b1c491a76bd5ca0deb165a6736d008ddf1356f70c506b697a281d2c7` | **false on default candidate**; true in completed-runtime fixture | candidate declaration fails Rank 30/32; in-memory completed declaration passes both engines |
| `runtime.externalRejected` | `blake3:7f4cd5c9e95d3213065935625aec78e85cb07986982e773a88715928a7c60b19` | pass | removing rank 30 from in-memory rule table fails the check |
| `media.accepted` | `blake3:65b1d6ae3956636b5f2339276b9a00e6fe2899d04713789bf57fc5b08040e312` | pass | invalid media model and missing media model fail `media.accepted` |
| `media.noRefusalRejected` | `blake3:979d3e32b258e25727c611ee26b1585804f1add2b9fd46412caf67bdc90a467c` | pass | removing rank 31 fails the check |
| `manifest.coverage` | `blake3:eb823358337a50a71d13db19205190a3e3570da565602cf988a8906c3ef5d4f6` | pass | manifest shrink and missing manifest fail `manifest.coverage` |
| `observer.coverage` | `blake3:b2c23d4801433c5f343eba8693e77e15687a93694812740e190f6de2d5a7fe57` | pass | observer shrink and missing observer model fail `observer.coverage` |

**`runtime.accepted` dependency:** the exact default candidate declares
`inPrismRuntimeComplete: false` and `graphicalAuthoringOnly: false`, so its honest observation is
10 of 11 with `runtime.accepted` failing (Rank 30/32). The test also supplies an isolated in-memory
fixture with those two declaration fields completed; `runtime.accepted` then passes 11/11 on both
engines and a complete-runtime fixture transcript is accepted by Rank 27/28. Resolving the default
declaration itself is the integration input of #8; it is not forged here.

## Acceptance 2 — one-to-one mapping and real hosted operations

- `verifier/capability-transcript.mjs` derives the 11 check IDs and the five advertised capability
  groups from the exact served models. `reviewCapabilityReport` and
  `verifyCapabilityTranscript` require exact set equality, uniqueness and observation backing for
  every entry; no check, advertised row or observation may be omitted, duplicated or invented.
- Advertised capability observations (native and portable identical):
  - grant types: `authorization_code`, `refresh_token`;
  - auth methods: `none`, `rfc7523_client_assertion_extraction`;
  - scopes: `uor:read`, `uor:mutate`, `uor:publish`, `uor:admin`;
  - discovery endpoints (8): `/.well-known/oauth-authorization-server`,
    `/oauth-authorization-server.json`, `/.well-known/openid-configuration`,
    `/.well-known/oauth-protected-resource`, `/.well-known/oauth-protected-resource/mcp`,
    `/oauth-protected-resource.json`, `/oauth/client-metadata.json`, `/.well-known/jwks.json`;
  - MCP methods (19): `initialize`, `notifications/initialized`, `ping`, `tools/list`,
    `resources/list`, `resources/templates/list`, `resources/read`, `prompts/list`, `prompts/get`,
    `completion/complete`, `logging/setLevel`, `prism_render_media`, `prism_model_graph`,
    `prism_workspace_draft`, `prism_assemble_bundle`, `prism_preview_candidate`,
    `prism_verify_standards`, `prism_replay_vectors`, `prism_compile`.
- Each advertised row has an observed positive and negative: OAuth lifecycle with self and external
  ChatGPT CIMD profiles, 15 refused negative checks per profile, clock offsets
  `[0, 3601, 86401, 2592001]`, refresh rotation, expired bearer 401 and expired refresh rejection;
  discovery matches the served model and detects model drift; the official MCP SDK
  (`Client` + `StreamableHTTPClientTransport`) observed initialization, 29 public tools, 22
  resources, 5 prompts, resource read and replay on both engines; capability tools return their
  expected outcomes and refuse stale/invalid inputs. All 15 media projections render with emission
  receipts, the ZIP contains BagIt `bagit.txt`/`manifest-sha256.txt`, emission verification matches
  the receipt, and flow create/get/verify succeeds.
- Issued candidate transcript: [`capability-conformance-transcript.json`](capability-conformance-transcript.json)
  - file SHA-256 `c35d698f9df304e597236b6e81447617588bc7ae5ebb859956da444a5ab487d7`
  - file BLAKE3 `blake3:a1a21e9c7b44bab5a50cccdd3444cc1c85b988c74e115100165cd139b42be428`
  - canonical SHA-256 `84193c2a3e1780154e9371c5049b8391cf7d0ca3b81087b1d642220bf2b10e47`;
    canonical BLAKE3 `blake3:ab1ba22d5a887bf2cde3dc99de8b245d44c0b10b9dfa99dd91c749e8ba1fb8e0`.
  It is bound to exact candidate kernel, bundle, UI, protocol, observer, media, emission, flow and
  rule-table digests. Because `runtime.accepted` remains false on the default candidate, its
  `allChecksPassed` is truthfully `false`; the complete-runtime fixture transcript has digest
  SHA-256 `190b361496928eca36ace6acada2a1720283d38cccbe966db4ac0553691b1cf6` /
  BLAKE3 `blake3:ca0fa5dfa7f332e7a7b9d4d27848aa1a417e462c069886c2149f5811e84e655e` (fixture only).
- **Real hosted read-only observation** (`tests/capability-hosted.mjs`, captured in
  [`capability-hosted-observation.json`](capability-hosted-observation.json), 2026-12-22T19:17:05Z):
  all 8 discovery endpoints returned 200; official MCP SDK connected to
  `https://prism.uor.foundation/mcp` and observed version `1.51.0`, kernel `7.8.0`, 29 tools, 13
  resources, 5 prompts, resource read (`ranks: 41`, `closureGates: 21`) and replay summary
  `replayedChecksPassed: 10, allPassed: true`. That kernel is stale against candidate `1.52.0`/`7.9.0`
  (29 public tools vs candidate 29 public / 33 manifest tools; 13 vs 22 resources), so its summary
  cannot substitute for the candidate transcript.

## Acceptance 3 — publisher Rank 27 result and stale/forged rejection

- **Observed publisher Rank 27 result on the candidate's pending transcript**: live
  `prism_assemble_bundle` at `https://prism.uor.foundation/mcp` returned HTTP 200,
  `assembled: true`, `admissionPassed: false`, contradiction
  `UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN` — “Protocol model, witness, or capability transcript
  failed bijection verification (Rank 27)”. This matches the earlier recorded SCM review
  (`build/prism-1.52.0-scm-review.json`, `hostedArtifactCheck.contradictions`). The issued candidate
  transcript document passes the hosted standalone Rank 27/28 document check (`admissionPassed:
  true`, `contradictions: []`, 89,721 response bytes). Standalone document admission does not bind
  the candidate kernel; kernel binding is enforced by the verifier below. Full candidate release
  admission remains blocked by the pending standards witness (#32) and incomplete runtime
  declaration (#8), not claimed here.
- Candidate local `prism_assemble_bundle` Rank 27/28 audit passed on both engines (`assembled:
  true`, `admissionPassed: true`, no `UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN` or
  `MOCK_OR_TOY_VERIFICATION_FORBIDDEN` contradictions).
- 21 mutations were refused by `verifyCapabilityTranscript` or the candidate Rank 27/28 audit:
  missing/duplicate/invented advertised capability; missing/duplicate/invented check entry; stale
  kernel digest; archived stale-kernel transcript (`work/new_capability-conformance-transcript.json`);
  substituted digest/observation; mock verification flag; tampered check-definition digest; missing
  group; forged positive `runtime.accepted`; missing advertised map; absent negative vector;
  self-CIMD-only; zero-clock-only; missing negative-test count; failed portable parity; and the
  hosted replay summary substituted for the candidate transcript.

## Limits

- Engine and OAuth lifecycle checks run on in-process fixture kernels with isolated storage and
  fixture client metadata; no hosted ledger writes, signatures, production activation or private
  data are involved.
- The completed-runtime 11/11 fixture is an in-memory declaration fixture only; the default
  candidate and written bundle remain unchanged and retain the honest `runtime.accepted` failure
  pending #8.
- Hosted observation is read-only and its kernel `7.8.0`/version `1.51.0` is stale against this
  candidate; it is recorded as an independent live observation and explicitly rejected as a
  candidate substitute.
