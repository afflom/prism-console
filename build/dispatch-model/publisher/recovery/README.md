# Public recovery views for Prism 1.52.0

This is an **unsigned translator candidate**. The original host, MCP, GraphQL, authentication, proposals and activation retain their existing behavior. No issuer data, enrollment, authorization fallback, backend or new storage is included. The candidate does not restore signed-in functionality. The release snapshot records the declared workspace revision. It does not attest to current proposal or account state.

## Files

- The preferred entry is recovery.mjs with its adjacent, byte-identical original-host.mjs.
- The standalone ES module is recovery-candidate.js. Its original host prefix retains all helpers. Only the default export changes, with a separate candidate notice and router.
- release.json describes the public sources and the digest of each generated view. SHA256SUMS covers all four files. Preserve the released original as the rollback entry.
- routes.json declares the exact origin, method, release, source digests and allowed public projections. No request selects a source URI or arbitrary field. The original module serves every other request unchanged.

## Reproduce and verify

Run with Node 22.23.2 from build/dispatch-model after the existing identity workflow prepares publisher/cloudflare/worker/shim52.mjs and publisher/cloudflare/verification/public-log.json. The build consumes only pinned public data. It needs no network, credentials, account or local inventory. The inventory digest in routes.json identifies the previously reviewed image. The builder verifies the actual kernel bundle and release assets independently from the public receipts and translator.

```sh
node publisher/recovery/verify.mjs
```

To retain an unsigned build, choose a new directory for OUTPUT.

```sh
node publisher/recovery/assemble.mjs "$OUTPUT"
node publisher/recovery/checks.mjs "$OUTPUT"
(cd "$OUTPUT" && sha256sum -c SHA256SUMS)
```

Verification builds twice and compares all bytes with the reviewed digest manifest. It exercises both outputs, checks all 17 recovery paths and compares public MCP replies against the released documents. Two public document bodies come from receipt chunks and five from build/bundle.json. The guest chunk manifest binds all seven through BLAKE3. The four unavailable fixture bodies are tested for unmodified behavior against the original guest with upstream 404 responses. This comparison does not prove availability of those four documents. The test also covers stale and missing sources. Release admission and activation are separate.

## Public GET views

- /recovery contains the human-readable page.
- /recovery/release.json carries the source and response hashes.
- /recovery/mcp-snapshot.json and /recovery/mcp-manifest.json serve the exact public JSON documents.
- /recovery/adrs.json returns the original snapshot's adrs field.
- /recovery/prisms/{name}.json returns one of twelve original prism records. See the metadata for the exact links.

Each view retrieves its original documents through new anonymous GET requests to the released host, without copying request headers or environment bindings. It requires SHA-256 equality for the original translator and all documents used by the view. Changed bytes return 503 RECOVERY_RELEASE_CHANGED. Missing data returns 503 RECOVERY_SOURCE_UNAVAILABLE. New versions require regeneration. Responses disable caching.

The signed guest already resolves eleven public MCP resources directly via resources/read, including uor://uor/context/agent-operating-context. The original guest still needs issuer bindings for get_workspace, resolve_resource and resources/read of uor://uor/adrs against a populated ledger. The ADR view above is a public JSON projection. It grants no MCP permissions.
