# Edge host

Receives HTTP, MCP and GraphQL requests, runs the kernel and returns the response.

**Outputs.** `/artifacts/edge-translator-shim.js` and `/mcp-manifest.json`, which lists the tools and the machine journeys.

**Services.** `edge.*`, `gateway.*`, `ingress.*`, `request.*`, `response.*`, `http.*`, `mcp.*`, `rpc.*`, `graphql.*` and `resource.*`.

**Files.** In [`src/`](../../build/dispatch-model/src/), `workflow.js` runs a multi-step tool call, `boot-machine.js` runs a compiled application and `preview.js` serves a proposal preview.

**Belongs elsewhere.** The adapters that read keys, grants and the publisher directory sit in the same script and belong to [Identity and access](identity.md).

**Rule of thumb.** The same request over HTTP, MCP and GraphQL should get the same answer.

**Check it.** `verifier/edge-decisions.mjs`, `verifier/machine-routes.mjs` and `verifier/machine-journeys.mjs`.
