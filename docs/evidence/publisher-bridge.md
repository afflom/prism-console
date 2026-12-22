# Publisher bootstrap and recovery

## Live parent observed on 22 December 2026

The authenticated Prism Console connection reported maintainer access. Both the public and authenticated MCP interfaces identified the same stable workspace. The [parent record](../../build/dispatch-model/models/publisher-parent.json) pins the workspace revision, serving executable, release, promotion, candidate, kernel manifest and MCP revision separately. The workspace revision and MCP revision have different meanings.

A second public read through the test client confirmed the promoted candidate, release digest, channel head and serving executable. The active catalog listed only `stable`. Live artifact digests and byte counts matched the archived copies of `/mcp-manifest.json`, `/artifacts/edge-kernel-manifest.json` and `/artifacts/edge-translator-shim.js`. The workspace pin still matched after the reads.

The published GraphQL schema exposes artifact staging, countersigning, approval and `deployApprovedRelease`. The installed edge adapter resolves its serving kernel before dispatching candidate preview requests. The candidate URL does not establish a separate running installation. The Testnet operator resolves to `uor://prism/prisms/testnet/operator`. Its live MCP verification tool accepts graph operations. The live tools do not advertise a worker provisioning operation with directory and storage bindings.

The 1.52.0 contributor manifest adds `rebuild_workspace`, `save_revision`, `open_revision`, `build_revision`, `preview_revision` and `run_testnet` relative to the pinned installation. Tool discovery alone cannot establish that the new runtime is installed.

## Recovery rehearsal

After the [contributor build and dependency installation](../../README.md#reproduce-the-contributor-build), run these commands in `build/dispatch-model`.

```sh
node tests/publisher-bridge.mjs
node tests/publisher-bridge.mjs --live
node --max-old-space-size=1900 tests/rollout.mjs --publisher-bridge
```

Only the second command reads the live publisher. It makes public, read-only MCP calls. It checks the release chain and archive and exercises rejection of a stale workspace, a missing artifact and a missing channel.

The first command reconstructs the complete rollback image from the pinned archive, checking all 37 chunked assets against their BLAKE3 commitments and the assembled image against SHA-256. The third uses fresh, filesystem-restricted processes and an isolated slot. A partial staging file left the original version active. Stale parent and corrupted image checks failed in both directions. After activation, native and portable workers reproduced the complete candidate from its own compiler inputs and passed 81 transitions apiece. A partial rollback file left the active candidate unchanged. Reopening the restored parent reproduced the original inventory.

| Isolated slot | Version | Assets | Image SHA-256 |
| --- | --- | ---: | --- |
| Before and after rollback | 1.51.0 | 41 | `4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01` |
| During rehearsal | 1.52.0 | 42 | `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd` |

## Outstanding hosted checks

The publisher still needs to provision an isolated worker with the Foundation directory and private durable storage. Record its environment identifier, the installation receipt and fresh worker readback. Verify the graphical editor, discovery, revision operations and two independently selectable Testnets there. Repeat interrupted installation and rollback on that worker before accepting #35. The local rehearsal provides no hosted activation receipt. No release was signed or promoted.
