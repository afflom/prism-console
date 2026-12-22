# Private personal namespace publication review (PR #22, J-27)

Work branch: `migration/personal-publish`. Branch base: `1b866f4`. Candidate:
`build/dispatch-model/build/handoff-files-child.json`, SHA-256
`197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`.

Environment: Node.js 22.23.4, native and portable Wasm kernels, local Chromium
(`/usr/bin/google-chrome`, headless) and an isolated fixture account/Rekor ledger.
**This is a fixture run, not a hosted publisher ledger.** The owner and unrelated fixture
subject are redacted as `sha256:74388d7e5c1ea499` and `sha256:790071235fc75a7d`; no private keys,
bearer tokens, draft keys or personal contact data are recorded.

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
node --max-old-space-size=1900 tests/personal-publish-review.mjs
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/handoff-files-child.json
```

`first-build.mjs` keeps child SHA-256 `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`;
staging passes 86 native and 86 portable checks.

## Acceptance 1 — save over MCP, recover in browser, private default and owner signature

- `prism_workspace_draft` (`put`, draft `p22-v020`) returned `stored: true`, `durable: true`,
  `sealed: true`, `owner` and `targetNamespace` equal to the owner subject, `targetLayer: personal`,
  `defaultVisibility: private` and model kappa
  `blake3:9ecf61fdffe95a3c520d54fe91b08d87b663172d729c63d7cd701dc124a835d0`.
  The submitted model omitted `visibility`; the private default came from the workspace boundary.
- Local Chromium opened `#scm`, selected the personal namespace scope, refreshed durable drafts, and
  recovered draft `p22-v020 -> <owner-subject>` with the rendered visibility selector defaulted to
  `private` (`Private (E2EE Default)`).
- Clicking the rendered `Sign & Publish` button signed with the owner's fixture Ed25519 key and
  displayed:
  `Published <owner-subject>/prisms/p22demo v0.2.0 (private) -> logIndex 4456000003`.
- Browser network sequence included `workspaceDrafts`, `namespacePrisms`,
  `prepareNamespaceCommitStatement` (200) and `publishNamespaceCommit` (200); no `submitGraphDelta`
  occurred and there were zero page errors.
- Published receipt: `published: true`, `namespace: <owner>`, `layer: personal`, `prism: p22demo`,
  `version: 0.2.0`, `parentRevision: genesis:<owner>`, `commitRevision`
  `0e0f418ec4443a44a14ece85f5faadc57cb4d419d1e87ef079139b9ce98cbfcf`,
  `modelKappa: blake3:9ecf61fdffe95a3c520d54fe91b08d87b663172d729c63d7cd701dc124a835d0`,
  `visibility: private`, `sealed: true`, Rekor fixture log index 4456000003.
  Emission receipt source model kappa matches the published model, target matches the personal
  Prism URI, and `graphqlOp` is `prepareNamespaceCommitStatement`.
- The UI model's J-27 journey has steps `scm-scope-personal-btn`, `scm-personal-refresh-btn`,
  `prepareNamespaceCommitStatement`, `publishNamespaceCommit`, `namespacePrisms` and publication
  readback checks `reload`, `private`, `system`.

## Acceptance 2 — fresh-process decrypt, resolve, compile and unchanged system revision

Two fresh child processes (native and portable Wasm) loaded the bundle, replayed the captured fixture
Rekor posts into an isolated ledger, and read the namespace as the owner with the derived draft key:

| Check | Native fresh process | Portable fresh process |
|---|---|---|
| `namespacePrisms` | count 1, revision `0e0f418e…fcf`, container private/sealed | identical |
| `resolveResource` | `layer: personal`, `visibility: private`, `sealed: true`, decrypted model returned | identical |
| `prism_compile` (`compile_wasm`) | `compiled: true`, `conforms: true`, SHA-256 `17d5a8616e845191fcb094e75d036c022fb96ab59ce4336d1c53bcc428b31f12`, 414 bytes | identical |
| Personal workspace | revision `0e0f418e…fcf`, version 0.2.0, `commitCount: 1`, component `p22demo` | identical |
| System workspace | version 1.52.0, revision `daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f` | identical |

The system workspace revision was unchanged before browser publication, after browser publication
and after retry; fresh processes read the same 1.52.0 revision. No mutation to
`uor://uor/containers` was issued.

## Acceptance 3 — refusals and one-commit retry

| Attempt | Result | Observed outcome |
|---|---|---|
| Wrong draft key: sealed index | HTTP 200 | `namespacePrisms` returns genesis count 0 and empty containers; no model or container is exposed |
| Wrong draft key: resolve/run | HTTP 403, `-32003` | `UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: personal Prism is private or capability scope does not match` |
| Missing draft key: resolve/prepare | error code | `PRIVATE_NAMESPACE_KEY_REQUIRED` |
| Unrelated account: index/resolve/run | HTTP 403, `-32003` | `UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN` |
| Unrelated account publishing owner envelope | HTTP 403, `-32003` | `UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: caller does not own target personal namespace` |
| Prepare against another namespace | HTTP 403, `-32003` | `only the personal namespace steward can commit to this namespace` |
| Signed envelope altered to another target namespace | HTTP 403, `-32003` | `caller does not own target personal namespace` |
| Retry of the same signed publication statement | HTTP 200, published | same commit revision `0e0f418e…fcf`; namespace count 1, `commitCount: 1`, same revision; system workspace still unchanged |

The retry creates another fixture Rekor log entry for the same signed statement in the isolated
ledger, while the personal namespace retains exactly one commit and one container at the same
revision.

## Limits

- Account, Rekor and personal namespace state are isolated fixtures; the fresh processes replayed the
  captured fixture ledger posts. The hosted console ran in local Chromium through bundle route
  interception, not on the public deployment.
- No hosted publisher admission, activation or production ledger claim is made.
