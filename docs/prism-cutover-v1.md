# Prism Project Administration & Operational Cutover (`migration/prism-cutover`, PR #40)

Reconciled all 8 project governance and operational domains into a BLAKE3-committed cutover record, rehearsed a complete two-maintainer change and recovery cycle with the external forge unavailable, verified zero mirror-repository dependencies across all 42 served assets and kernel manifest, built and validated a one-way public mirror export with cryptographic provenance, and validated the prepared cutover announcement.

> **Status note**: This PR delivers and verifies the cutover reconciliation, rehearsal, mirror-independence scanner, one-way public export, and prepared announcement (`status: "prepared-pending-final-migration-merges"`). Retiring external coordination awaits final merges of the remaining open migration PRs and team broadcast of the announcement.

## In-Prism Project Identifiers & Reconciliation

Reconciliation digest: `blake3:e729f8cbd2e011a133a2c1cd5e50ad645b5df7f6ad3bffb965b78d47575edce2`

| Domain | Reconciled State |
|---|---|
| `memberAccess` | `uor://uor/containers` — distinct `uor://` identities (`uor://afflom`, `uor://maintainer-beta`, `uor://operator-ci`) |
| `agentGrants` | `uor://afflom/agents/antigravity` (delegator `uor://afflom`, role `operator`, scoped `uor://` resources) |
| `activeWork` | Work queue migrated via PR #39 (`uor://uor/containers#work-queue`); snapshot: `25` merged / `18` open / `40` total migration PRs |
| `codeAndModels` | Candidate `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`, kernel `e60b1251...`, source `blake3:8a59e62d...`, `42` assets, `36` standards |
| `documentation` | `docs/standards-witness-v1.md`, `docs/publisher-rehearsal-v1.md`, `docs/prism-cutover-v1.md`, `docs/private-revisions-v1.md`, `docs/publisher-identity-v1.md`, `docs/preview-reuse-v1.md` |
| `releaseHistory` | Live stable `1.51.0`, revision `daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f`, serving `blake3:1a8b52f8dc8cfba3e3a5f5c944d6141b28d166663b890cb7538504b043d9c3d5`, `1` channel (`stable`), `21` releases, `48` proposals, `21` promoted |
| `operationalOwnership` | Primary `uor://afflom`, distinct secondary `uor://maintainer-beta` |
| `recoveryProcedures` | Archived 1.51.0 rollback bundle `4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01` (kernel `965672260ef19f34e348d9215bb5f4cb3f92e077633e0b3ce32719ec0182e4a7`, `41` assets), rehearsed in PR #37 |

Negative inventory checks rejected (4 / 4): `duplicateMember`, `samePrimaryAndSecondaryOwner`, `invalidAgentUri`, `missingRecoverySection`.

## Two-Maintainer Forge-Offline Rehearsal

Executed across two isolated forked cold worker PIDs (zero shared memory; disk-backed SQLite `grants.sqlite` & `ledger.sqlite` plus `PRISM_DIRECTORY`). Outbound `fetch()` blocked every external host with `EXTERNAL_FORGE_UNAVAILABLE`.

| Step | Worker PID | Actor / Token Hash | Result |
|---|---:|---|---|
| Enroll contributor + normal change | `72298` | `uor://maintainer-beta` (`f89c06902ce3a447`) | Enrolled `uor://contributor-gamma` (`b40fcef861006571`); built & saved `edit-f1610eb59df...` (`blake3:f1610eb59df0c6bd3e9bc0f95e95f509503edf203efb8fadcbae0d2181cd93d4`, bundle `blake3:3ed1f5bddd156e6395e7cf2dffaab490ef51e2f0ae7e948507fe838e783c8bb2`); provisioned & started Testnet `cutover-rehearsal` (`3f28651b144fe93cc6f29a5819a91970ec3b4c7064a0c73bcbb4dad5379e3d28f51126babbbb9eea`); `prism_verify_testnet` caught `52` defects; prepared GraphQL review statement PAE |
| Revocation check (sovereign `uor1.`) | `72755` | `uor://contributor-gamma` (revoked) | HTTP `200`, `authenticated: false`, `role: "anonymous"` |
| Revocation check (`oauth2-cimd-pkce`) | `72755` | `uor://contributor-gamma` (revoked) | HTTP `200`, `authenticated: false`, `role: "anonymous"` |
| Ownership transfer & isolation | `72755` | `uor://maintainer-alpha` (`75053f0260ba16b4`) | Workspace `1.52.0` readable, prepared review statement PAE, cross-account private Testnet hidden (`crossAccountPrivateTestnetIsolated: true`) |
| Cold Testnet recovery | `72755` | `uor://maintainer-beta` (`a7dbcdcbb32f92c6`) | Recovered `Running` Testnet `cutover-rehearsal` with exact bundle digest; `ledgerEntriesAfterChange: 3`, `ledgerEntriesAfterRecovery: 3` (`0` recovery writes) |

Additional invariants verified:

- `blockedExternalCalls: 0` (neither worker attempted to reach any external forge host).
- `rawSecretsInSqlite: 0` across both `grants.sqlite` and `ledger.sqlite`.
- **Role mapping note**: When active, `uor://contributor-gamma`'s `oauth2-cimd-pkce` session reported `role: "maintainer"` via the candidate's `identity.publisher` handler; revoking the certificate in `PRISM_DIRECTORY` immediately downgraded both sovereign `uor1.` and `oauth2-cimd-pkce` sessions to `authenticated: false, role: "anonymous"`.

## Mirror Independence & One-Way Public Export

- **Mirror scan** (`scanMirrorDependencies` across `42` served assets + manifest):
  - `mirrorDependencyCount: 0` (zero forge repository URLs, `api.github.com`, `raw.githubusercontent.com`, `gitlab.com`, or webhook/callback dependencies).
  - `optionalOidcIssuerCount: 11` generic optional OAuth issuer strings (`"https://github.com"` alongside Google & Microsoft) in `/artifacts/console-ui-model.json`, `/artifacts/prism-runtime-library.json`, `/artifacts/prism-workspace-source.json`, `/index.html`, and `/manager-app.js`.
  - Synthetic mirror URL injection (`https://github.com/afflom/prism-console`) caught: `syntheticMirrorCaught: true`.
- **One-way public mirror export** (`buildPublicMirrorExport`):
  - `direction: "one-way-prism-to-mirror"`, `publicAssetCount: 42`, `privateLeaks: 0`.
  - `provenanceDigest: blake3:96410afa501edf5d45f2e8ca404631f4d1f0b2b59249502762ecc955fc5b331b`.
  - Synthetic private-leak rejections (3 / 3): `privateDraftRef`, `uorSignedToken`, `privateKeyPem`.
- **Prepared cutover announcement** (`verifyCutoverAnnouncement`):
  - `valid: true`, `status: "prepared-pending-final-migration-merges"`, `digest: blake3:31341a324d476857a45a0e46a4cd07cc1f51f0cba3158506fed62df2085b95a1`.

## Additional Regression

- `tests/stage.mjs --bundle build/handoff-files-child.json`: passed `86/86` independent frame, statement, and model admission checks on both Native and Portable engines.
