# Contributor agent delegation evidence (PR #13, J-33)

Candidate: `build/dispatch-model/build/handoff-files-child.json`, SHA-256
`197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`.

**This is a fixture run.** It uses isolated workers, disposable accounts and the
fixture ledger from `tests/fixtures.mjs`, on Node.js 22.24.0. The hosted service
at `https://prism.uor.foundation/mcp` was not contacted. The full redacted
results are in [mcp-delegation.json](mcp-delegation.json), which holds key
fingerprints and outcomes only.

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
node --max-old-space-size=1900 tests/mcp-delegation.mjs --print
```

## How the agent is kept separate

The contributor agent is a separate operating system process that uses
`@modelcontextprotocol/sdk` 1.32.2 over HTTP. It creates its own Ed25519 key and
sends out only the public half. The account process holds the human key and
approves account records with it. No request on the agent's channel contained the
human public key. The agent does receive the draft key for private drafts, which
encrypts content and signs nothing.

Every scenario ran on the native and the portable Wasm engine with the same
outcomes. A cold worker has a fresh module instance, so only the ledger and the
OAuth grant store carry over.

## 1. Discovery and derived identity

| Client | `who_am_i` | Tools listed |
|---|---|---:|
| No credential | not called | 29 |
| Agent key before delegation | anonymous, no resources | |
| Agent key after delegation | `<account>/agents/helper`, owner `<account>`, role `contributor`, resources `<account>/*` | 33 |
| Agent bearer claiming the account and the maintainer role | same agent identity as above | |
| Agent OAuth session (PKCE, `uor:read`) | same agent identity as above | |

Both listings match the published manifest. The OAuth session was refused an
edit with `403 insufficient_scope`.

## 2. Allowed edit and refusals

The agent saved a private draft in the account's workspace. The account read the
same model from the ledger through a cold worker. Each refusal below added zero
ledger entries.

| Agent request | Result |
|---|---|
| Read another account's workspace, list its drafts, write a draft there, prepare a commit there | `403` for all four |
| Sign and submit an account update that raises its own role to operator | `403` |
| Sign and submit an account update that adds a second agent | `403` |
| `prism_reconcile_patch` | `401` |

The other account still had zero drafts, and the first account's agent list was
unchanged.

## 3. Revocation

The account revoked the agent with its own signature. Afterwards `who_am_i`
returned an anonymous identity with no resources, and the read, workspace,
`prism_mutate` and edit calls returned `401`, in each of these cases:

- the session that was already open
- a new session on a cold worker
- a bearer signed before the revocation

The earlier OAuth access token was also anonymous and refused. The account then
edited the agent's draft and read its change back through a cold worker. It
reported zero active agents.

## Checks on this report

[`verifier/mcp-delegation.mjs`](../../build/dispatch-model/verifier/mcp-delegation.mjs)
states each required condition separately from the journey. It refused all 15
altered copies of the report, including a wider scope, a recorded write after a
refusal, and a session that survived revocation.

## Observations for later work

- `/oauth/token` still answers `200` to a refresh request from a revoked agent.
  The new session has no authority, as the results show. Refusing the refresh
  would end the grant sooner.
- `tools/list` returns the full catalogue to any request that carries a bearer,
  including an unknown or revoked one. Calls are still refused.

## Not covered

- The hosted 1.51.0 service and a publisher-backed ledger. The same journey
  needs a run there once the candidate is hosted.
- The onboarding page buttons. This run delegates and revokes through the same
  signed account records that the page submits.
