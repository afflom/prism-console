# Private Revisions & Compiler Lineage Verification (`PR #15`)

This report documents end-to-end verification of `preview_revision`,
`save_revision`, `open_revision`, `build_revision`, encrypted artifact parts,
delayed-index recovery, secret non-exposure, access/integrity refusals, and
independent compiler lineage reconstruction. All checks ran in an isolated
fixture ledger with disposable Ed25519 accounts/keys and external `fetch`
disabled. No credentials or private account records are included.

## Scenario 1 — Revision Lifecycle & Replacement Manager

- **Seed installation**: `41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d`
- **Child installation (replacement manager)**: `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`
- **Baseline revision (`witness-catalog-authority.json` + `handoff-release-files.json`)**:
  - `reference`: `edit-f6c845751e6...` (redacted UUID suffix)
  - `checkpointBlake3`: `blake3:f6c845751e6f24e204620c9790400dd65c7933b1d4742075ffe8f9c5d2c37625`
  - `bundleBlake3`: `blake3:4d260f0b2481b7929c4c73f00758269c15d8a2937c623ce8cf5628e0a0b28d6e`
  - Writes during `save_revision`: `1` (Native host); writes during cold `open_revision` + `build_revision` (Portable Wasm host): `0`.
- **Replacement manager revision (`compiler-release-lineage.json`)**:
  - `reference`: `edit-f1610eb59df...` (redacted UUID suffix)
  - `checkpointBlake3`: `blake3:f1610eb59df0c6bd3e9bc0f95e95f509503edf203efb8fadcbae0d2181cd93d4`
  - `sourceBlake3`: `blake3:41bb09c28f1ab7d11b12c6e4ae08cb262d0039130aef96049d48aa58115dc588`
  - Cold `build_revision` performed `0` ledger writes.

## Scenario 2 — Encrypted Parts, Delayed Indexing, Retries & Secret Non-Exposure

- `put_artifact` stored a sealed, durable, private record (`1` ledger write).
- Both Native and Portable Wasm hosts passed:
  - Transient single-miss recovery on pinned `get_artifact` (`delayIndex(uuid, 1)`).
  - Double-miss fail-closed refusal (`DRAFT_NOT_FOUND` / `ARTIFACT_CHUNK_NOT_FOUND`), followed by clean recovery on the next request.
  - Older unpinned `get_artifact` (no `recordUuid`) refusal under delay and recovery on the next request.
  - `3` concurrent retries returning identical bytes with `0` duplicate ledger writes.
  - Absent record refusal (`DRAFT_NOT_FOUND` / `ARTIFACT_CHUNK_NOT_FOUND`).
- **Secret non-exposure**: Inspected `63` captured ledger POST envelopes, `6` model edits, and `7` receipts — **`0` `draftKey` leaks** and `0` plaintext secret bodies in sealed ledger writes.

## Scenario 3 — Access/Integrity Denials & Independent Lineage Reconstruction

| Check | Result |
|---|---|
| `wrong_key_open` | Refused (`REVISION_UNAVAILABLE`) |
| `wrong_key_part` | Refused (`DRAFT_NOT_FOUND`) |
| `other_account_open` | Refused (`REVISION_UNAVAILABLE`) |
| `other_account_part` | Refused (`ARTIFACT_CHUNK_NOT_FOUND`) |
| `stale_base_open` | Refused (`REVISION_REQUEST_INVALID`) |
| `stale_base_save` | Refused (`REVISION_REQUEST_INVALID`) |
| Tampered part body | Detected by SHA-256 digest mismatch |
| Wrong `rekorUuid` / `sealed: false` / `visibility: 'public'` | Refused by `readPrivatePart` (`Private part differs from its receipt`) |
| Mutable name / wrong install pin / redirected receipt / misbound checkpoint | All `4` refused by `reviewWorkspaceRevision` |

**Independent compiler lineage reconstruction** (fresh empty working directory, `0` local files, `0` recovery writes):
- `rootSha256`: `41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d`
- `installationSha256`: `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`
- `reconstructedSha256`: `00717d97b74f9b714e7409ae1b6a56a147b09d3ebb698688daa3b54a7352658e`
- `ancestorOperations`: `4`, `successorOperations`: `2`, `functions`: `832`, `assets`: `42`.

## Independent Multi-Process OAuth 2.1 Recovery (`tests/private-revisions-recovery.mjs`)

In addition to the fixture suite above, `tests/private-revisions-recovery.mjs`
spawns **4 separate child manager processes** with **zero shared memory**,
persisting state exclusively in two disk-backed SQLite databases
(`grants.sqlite` for transactional OAuth 2.1 grants and `ledger.sqlite` for
Rekor entries/index). Each session performs a fresh OAuth 2.1 + PKCE sign-in
(`GET /oauth/authorize` -> signed code -> `POST /oauth/token`) and connects via
`@modelcontextprotocol/sdk` `Client` + `StreamableHTTPClientTransport` (no
self-minted bearer tokens for MCP calls):

| Flow | Writer PID | Reader PID | Distinct Token Hashes (redacted) | `checkpointBlake3` | Output Digest | Ledger Rows (Save -> Recover) |
|---|---:|---:|---|---|---|---|
| Baseline (`handoff-files-seed.json`) | 50067 | 50418 | `b831f64e8acd3517`, `7b709c2df218b04b` | `blake3:f6c845751e6f24e204620c9790400dd65c7933b1d4742075ffe8f9c5d2c37625` | `bundleBlake3: blake3:4d260f0b2481b7929c4c73f00758269c15d8a2937c623ce8cf5628e0a0b28d6e` | `1 -> 1` |
| Replacement manager (`handoff-files-child.json`) | 50770 | 51272 | `a73d87d785279385`, `92c595fe23cf80ca` | `blake3:f1610eb59df0c6bd3e9bc0f95e95f509503edf203efb8fadcbae0d2181cd93d4` | `sourceBlake3: blake3:41bb09c28f1ab7d11b12c6e4ae08cb262d0039130aef96049d48aa58115dc588` | `2 -> 2` |

- `rawSecretsInSqlite`: `0` (`draftKey`, PKCE verifiers, authorization codes,
  access tokens, and refresh tokens absent from both SQLite files).
- Live publisher note: `who_am_i` on `https://prism.uor.foundation/mcp`
  (stable `1.51.0`) authenticates as `uor://afflom/agents/antigravity`;
  `save_revision` / `open_revision` / `build_revision` ship with `1.52.0`.

## Reproduction

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/handoff-files-child.json
node --expose-gc --max-old-space-size=1900 tests/private-revisions.mjs
node --expose-gc --max-old-space-size=1900 tests/private-revisions-recovery.mjs
```
