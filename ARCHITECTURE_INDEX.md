# Architecture index

One place to find out which part of Prism Console owns something, so a change lands where it belongs. It is a map. It approves nothing, blocks nothing and no check reads it.

It describes the active workspace in [`build/dispatch-model/`](build/dispatch-model/), read from the code at `85ebe24` on 22 December 2026. The grouping into nine components was made for this index from file headers and service names. It is a reading of the code and not an official design, so correct it wherever it is wrong.

## How the parts connect

```mermaid
flowchart LR
  S[Workspace source] --> C[Compiler and kernel]
  B[Bootstrap] -. installs a changed compiler .-> C
  C --> U[Console]
  C --> E[Edge host]
  E --> I[Identity and access]
  E --> R[Admission and release]
  E --> T[Testnets]
  C --> V[Verification]
```

## Components

| Component | Owns | Start here when you want to |
|---|---|---|
| [Workspace source](docs/architecture/workspace-source.md) | The editable model and the edit lists in `models/` | Change wording, a rule, a route or a policy that the model already describes |
| [Compiler and kernel](docs/architecture/compiler.md) | Turning the model into Wasm, scripts, manifests and one bundle | Add an edit operation or change what gets generated |
| [Console](docs/architecture/console.md) | The page people use | Change a control, a view or what the browser does after a click |
| [Edge host](docs/architecture/edge-host.md) | HTTP, MCP and GraphQL requests | Change a route, a tool's input or a response |
| [Identity and access](docs/architecture/identity.md) | Accounts, sign-in, grants and delegation | Change who someone is or what they may do |
| [Admission and release](docs/architecture/admission-and-release.md) | What may enter the ledger, and staging and signing a release | Change a refusal, a release check or the review queue |
| [Testnets](docs/architecture/testnets.md) | Named running instances and the planted-defect suite | Change how an instance starts, upgrades or stops, or what the suite reports |
| [Bootstrap](docs/architecture/bootstrap.md) | Seeds and the scripts that install a changed compiler | Make a change the installed compiler cannot make yet |
| [Verification](docs/architecture/verification.md) | Independent checks, tests and evidence | Prove a change, or question a result |

A page lists services by family, so `ledger.*` means every service whose name starts with `ledger`. Some families, such as `flow.*` and `inventory.*`, have not been placed on a page yet.

If a change fits two components, put it where the decision is made and let the other one read the result. If it fits none, open the pull request anyway and say so. That is useful news about the map.

## Where other answers live

| Question | Source |
|---|---|
| Why was it designed this way? | Prism's decision records, held in Prism under `uor://uor/adrs/`. The [specification](docs/uor-prism-v010-architecture.md) summarizes `adr-0011` to `adr-0021`. Cite a record by its address. This repository keeps no second set. |
| What is being worked on, and by whom? | [MIGRATION.md](MIGRATION.md) and the linked pull requests |
| Is this release ready? | [BOOTSTRAP.md](BOOTSTRAP.md#remaining-work-and-release-decision) |
| What was wrong in stable 1.51.0? | [The audit](docs/Prism-Console-Audit-1.51.0.md) |
| What has already gone wrong here? | [Shadow genome](docs/SHADOW_GENOME.md) |
| How do I contribute? | [CONTRIBUTING.md](CONTRIBUTING.md) |

The `src/`, `tests/`, `verifier/`, `bootstrap/` and `models/` folders at the repository root reproduce the earlier implementation, and `work/` holds the original archive. New work goes in the active workspace.

## Keeping it true

Change the line here when you move or rename something it names. If you miss one, anyone can fix it later. When this index and the code disagree, trust the code and correct the index.
