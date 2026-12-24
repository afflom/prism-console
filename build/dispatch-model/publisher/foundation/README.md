# Foundation publisher verification fixture

This fixture exercises Prism 1.52.0 through a private HTTP/1.1 Unix socket and SQLite. It uses the exact released host and disposable state. Keep it isolated from live traffic. A passing replay proves behavior in this fixture only.

## UOR source of behavior

The verified 1.52.0 workspace in `/artifacts/prism-workspace-source.json` and its associated models define the executable behavior.

| Declaration | Verification responsibility |
| --- | --- |
| `/artifacts/edge-wasm-host-model.json` | Exercise the emitted `uor.edge.wasm-host.v3` contract and `uor.wasm-host.abi.v4` shim. |
| `/artifacts/oauth-protocol-model.json` | Preserve the declared issuer, endpoints, audience and authorization protocol. |
| `/artifacts/edge-kernel-manifest.json`, `models/edge-dispatch.json` | Check dynamic paths, prefixes, candidate routing and kernel dispatch. |
| `runtime.services.ingress.request`, `request.route`, `ingress.exchange` | Forward accept, mcp-session-id, x-uor-emission-tag and content-type. |
| `identity.accountToken`, `mcp.access`, `graphql.resources`, `draft.readKey` | Preserve authorization, x-uor-capability and x-uor-draft-key. |
| `models/directory-decisions.json`, `models/grant-policy.json` | The generated host validates publisher records and computes grant transitions. The storage binding supplies durable transactions. |

The transport takes the canonical HTTPS origin from the verified runtime. It preserves application fields generically, including fields introduced by a later UOR model. It rejects duplicate or ambiguous framing and removes hop-by-hop and untrusted proxy metadata. The transport does not choose a release, classify routes, inspect credentials or decide permissions. The declarations above describe observations to verify. They are not an HTTP allowlist. The manifest alone does not establish what is safe for anonymous access. A generated binding must preserve directory revocation and OAuth checks. Keep socket framing, private file access, request bounds, transaction durability and shutdown in the host substrate.

## Reproducible verification

Use Linux with Node 22.23.2 and built-in SQLite. The identity workflow prepares the pinned public host and replay receipts. Set HOST_FILE to that verified host and OUTPUT to a new disposable directory.

```sh
node prepare.mjs "$HOST_FILE" "$OUTPUT"
PRISM_TEST_HOST="$HOST_FILE" node --test --test-concurrency=1 serve.test.mjs runtime.test.mjs partitions.test.mjs verification/runtime.test.mjs
```

The assembler checks the host digest and writes six allowlisted files and SHA256SUMS. Compare its manifest digest against the independently reviewed output. A checkout and package installation are unnecessary inside the assembled fixture.

For manual isolated verification, set FIXTURE to an absolute, canonical, private, disposable directory. The service account must own it. Use disposable certificates only. Run init once for a new fixture, never for recovery.

```sh
cd "$OUTPUT"
sha256sum -c SHA256SUMS
umask 077
mkdir -m 700 "$FIXTURE/state" "$FIXTURE/run"
node serve.mjs init "$FIXTURE/state"
node serve.mjs run "$FIXTURE/state" "$OUTPUT/host.mjs" "$FIXTURE/run/publisher.sock"
```

A listening socket does not establish identity readiness. Without an approved fixture directory at state/directory.json the MCP check must return 503, even when the public manifest is readable. The automated replay supplies synthetic certificates and verifies identity. The transport expects HTTP/1.1 with Host prism.uor.foundation behind a trusted Foundation TLS ingress. Disable request and credential logging, caching of private replies and automatic retries of writes. Limits are 8 MiB of input, 16 KiB of headers, 16 active operations, 64 connections and a 60-second response deadline. Cancellation cannot undo committed writes.

## Isolated partition verification

The CLI continues to open the original single database. The programmatic fixture accepts
`openRuntime({hostPath,directoryPath,layout:{databases,pin}})` with an ordered array of
existing `{databasePath,databaseId}` records. Both modes use the same generated session
model. The two configurations are mutually exclusive. Neither opens a missing store.

The test provisions two disposable stores once and independently retains the digest
returned by `layoutDigest(issuer,databases)`. Keep that pin separate from mutable
configuration. Recomputing it during startup would defeat the ordering check. The
digest binds the publisher, generated key format, routing version and ordered store
identities. The released host first awaits the session read. That key selects one
partition by the first 32 bits of its digest modulo the pinned count. All reads, writes
and the generated expiry sweep for this transaction stay under its single lock.
Never resize or replace the layout in place. There is no repartition migration here.

## State and rollback invariants

- Keep directory.json, grants.sqlite and database.id in a mode 0700 directory as single-link mode 0600 regular files owned by the service account. Validate any replacement directory, write and sync it privately, atomically rename it in place and sync the parent. Check revocation immediately.
- Use one active writer on a local filesystem. Do not use independent SQLite replicas. Stop new requests and drain with SIGTERM before transferring ownership. Preserve grant consumption, refresh rotation, expiry, revocations, the database identity and the current directory as a consistent set.
- The fixture has no cross-store migration or production provisioning authority. Require verified lossless conversion before replacing a different store. If state cannot be preserved, leave the current authority intact. Never initialize over missing state or roll back to stale permissions. A rollback requires compatible prior code against current state after draining the writer.
