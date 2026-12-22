# Publisher Deployment, Recovery & Rollback Rehearsal (`migration/publisher-rehearsal`, PR #37)

Executed an end-to-end activation, cold-worker Native/Portable/Chromium readback, dual-Testnet isolation, private revision continuity, interrupted write recovery, exact rollback, and BLAKE3 hash-chained audit history rehearsal against the exact archived live 1.51.0 parent (`4149d5e0...`), 1.52.0 seed (`41a1919f...`), and pinned 1.52.0 candidate (`197b975a...`).

> **Scope note**: This rehearsal runs on an isolated local slot with 6 forked cold worker PIDs, disk-backed SQLite (`grants.sqlite` & `ledger.sqlite`), real OAuth 2.1 + PKCE, `@modelcontextprotocol/sdk` `StreamableHTTPClientTransport`, and headless Chromium — zero live publisher writes. It matches the live 1.51.0 parent digests (`4149d5e0...` / kernel `96567226...`) byte-for-byte. Live hosted publisher activation receipts remain gated on PR #35 provisioning an isolated publisher worker slot.

## Staging Closure Digests

| Image | Bytes | Assets | Bundle SHA-256 | Kernel SHA-256 | `parentRevision` | `inventoryDigest` |
|---|---:|---:|---|---|---|---|
| Archived 1.51.0 parent | 2,526,048 | 41 | `4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01` | `965672260ef19f34e348d9215bb5f4cb3f92e077633e0b3ce32719ec0182e4a7` | — | `eac2bf575038070c15fc556b7f0216a270f6c0ac078a0579a6a123c3cca84239` |
| 1.52.0 seed | 8,358,610 | 42 | `41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d` | `2cff674af973991a3aa13d5b32f2aab71ed516469af2816bfec8535396bc4e55` | `daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f` | `7e401972c9dc0b1f99c15567f52607ec97e7bffa8abf742c0d4b644ed967704d` |
| 1.52.0 candidate | 8,359,128 | 42 | `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd` | `e60b1251eb3fd632fb8f0bcc54691e4217d5228b8e94ba9f4c8d6f3cbc60896c` | `daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f` | `9cb8bcb91349a4c506e55d4e3928522edd09a35479a046970917b46fad0cfb37` |

Staging closure BLAKE3 commitments:

- Archived 1.51.0 parent: `blake3:5c6a5afaaa844f74bd4af8456be42f99672f6569c7cbdb13c588838bfc10517e` (kernel `blake3:3f7fba80d64681af65e88520aaa651f4583bb9cae0ce0faa6762c3d41b5c477d`)
- 1.52.0 seed: `blake3:97d116e48ff550d1470b8c8ccfda137bc9eed0140d2311e1fee1ea27d2edda6d` (source `blake3:238359af62d6f4a839dd081a2bebc5b19bd4519e91208ac09e678b8532984f51`)
- 1.52.0 candidate: `blake3:4d260f0b2481b7929c4c73f00758269c15d8a2937c623ce8cf5628e0a0b28d6e` (source `blake3:8a59e62d1c26c5497ea76c3ee1e758aec8ced2611430d2eda3f8008cdc077c07`)

### Staging Closure Negative Refusals (5 / 5 rejected)

| Case | Rejected | Code / Message |
|---|---|---|
| `truncatedBundle` | yes | `STAGING_BUNDLE_TRUNCATED_OR_INVALID_JSON` |
| `missingAsset` | yes | `STAGING_ASSET_COUNT_MISMATCH` (`41 !== 42`) |
| `oneByteMutatedAsset` | yes | `STAGING_BUNDLE_SHA256_MISMATCH` |
| `wrongKernelHead` | yes | `KERNEL_HEAD_MISMATCH` |
| `staleParentRevision` | yes | `STALE_PARENT_REVISION` |

## Dual Named Testnets & Pre-Upgrade Revision Continuity

- **`alpha` (upgraded to pinned 1.52.0 candidate)**: head `3f28651b144fe93ce3f0ec6a33539032dd156ac7cf80dabef5b4aa677f119fb246c96823f3d74652`, selected `blake3:4d260f0b2481b7929c4c73f00758269c15d8a2937c623ce8cf5628e0a0b28d6e`.
- **`beta` (kept on second version 1.52.0 seed)**: head `3f28651b144fe93c4477fcce3b86e639f171272b6724b4be3815448570fa1fe74f9f1e2e3c15a49a`, selected `blake3:97d116e48ff550d1470b8c8ccfda137bc9eed0140d2311e1fee1ea27d2edda6d`.
- **Pre-upgrade seed-source revision**: `edit-f6c845751e6...` (`blake3:f6c845751e6f24e204620c9790400dd65c7933b1d4742075ffe8f9c5d2c37625`):
  - Refused with `STALE_WORKSPACE` by candidate cold workers (source-bound isolation across manager versions).
  - Reopened cleanly with matching `checkpointBlake3` on cold seed reader worker PID `66954` with `0` recovery writes.
- **Candidate-source revision**: saved on native cold worker PID `65755`, reopened identically on portable cold worker PID `66103` (`ledgerEntriesAfterCandidateSave: 8`, `ledgerEntriesAfterRecovery: 8`, `0` recovery writes, `0` raw secrets in `grants.sqlite` and `ledger.sqlite`).

## Cold Workers, Clean MCP SDK & Browser Readback

| Role | PID | Engine | Bundle SHA-256 | Kernel SHA-256 | Assets | Result |
|---|---:|---|---|---|---:|---|
| `seed-writer-native` | `65296` | `native` | `41a1919f...` | `2cff674a...` | 42 | Saved seed revision, provisioned `alpha` & `beta` |
| `candidate-native` | `65755` | `native` | `197b975a...` | `e60b1251...` | 42 | 33 MCP tools, `STALE_WORKSPACE` on seed source, dual Testnet registry read, `/mcp-manifest.json` `d96751d7...`, saved candidate revision (`tokenHash: 101c4c979804af13`) |
| `candidate-portable` | `66103` | `portable` | `197b975a...` | `e60b1251...` | 42 | 33 MCP tools, `STALE_WORKSPACE` on seed source, dual Testnet registry read, `/mcp-manifest.json` `d96751d7...`, reopened candidate revision (`tokenHash: 952e662bf8302b95`) |
| `seed-reader-native` | `66954` | `native` | `41a1919f...` | `2cff674a...` | 42 | Reopened pre-upgrade seed revision (`0` ledger writes) |
| `candidate-browser-native` | `67138` | `native` | `197b975a...` | `e60b1251...` | 42 | Chromium HTTP `200`, title `"Prism Console"`, `bodyTextLength: 810`, `/manager-app.js` `326,794` bytes, `0` page errors |
| `rollback-1.51.0-native` | `67230` | `native` | `4149d5e0...` | `96567226...` | 41 | HTTP `200` on `/` & `/mcp-manifest.json` (`version: "1.51.0"`), exact restored head |

## Interrupted Attempts & Hash-Chained Audit History

- **Interrupted activation**: wrote `4,179,564` partial bytes to `active.staging.tmp`; `active.json` remained `41a1919f...`. Stale and truncated activation writes were refused. Retry recovered the orphan temp file (`recoveredOrphanTemp: true`) and atomically activated `197b975a...`.
- **Interrupted rollback**: wrote `1,263,024` partial bytes to `active.staging.tmp`; `active.json` remained `197b975a...`. Stale rollback write was refused. Retry recovered the orphan temp file and atomically restored `4149d5e0...` (1.51.0, kernel `96567226...`, 41 assets).
- **Audit chain**: `6` entries (`4` committed, `2` interrupted), `genesisDigest: blake3:0caec8e92b4da0a14bfc66c6c88a31a535aebcab0797814bb9bd63cce8869b28`, `headDigest: blake3:c4ec8ca13f8d889eacc886306420580a91c7c020a8cc18a3591b0b08a0fedb32`, `restoredToInitial: true`.

| Seq | Action | Slot | Status | Before Bundle | After Bundle | Entry Digest |
|---:|---|---|---|---|---|---|
| 1 | `initialize` | `stable-baseline` | `committed` | — | `4149d5e0...` | `blake3:0caec8e9...` |
| 2 | `activate` | `seed-1.52.0` | `committed` | `4149d5e0...` | `41a1919f...` | `blake3:d9fa620a...` |
| 3 | `activate` | `alpha-candidate-1.52.0` | `interrupted` | `41a1919f...` | `41a1919f...` | `blake3:3393013e...` |
| 4 | `activate` | `alpha-candidate-1.52.0` | `committed` | `41a1919f...` | `197b975a...` | `blake3:04c18790...` |
| 5 | `rollback` | `rollback-1.51.0` | `interrupted` | `197b975a...` | `197b975a...` | `blake3:6d658658...` |
| 6 | `rollback` | `rollback-1.51.0` | `committed` | `197b975a...` | `4149d5e0...` | `blake3:c4ec8ca1...` |

## Additional Regression

- `tests/stage.mjs --bundle build/handoff-files-child.json`: passed `86/86` independent frame, statement, and model admission checks on both Native and Portable engines.
