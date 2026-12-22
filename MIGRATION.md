# Move development and operations into Prism

The team can start from the [local build](README.md#reproduce-the-contributor-build) while the hosted workspace comes online. Each row opens the PR where the team will implement that task. The PR is the place to claim work, discuss a change and record its verification. Its first commit supplies an acceptance scenario. Use the live PR for current status.

## Start in parallel

- **Get the team in.** Start the publisher identity and storage bindings in [#9](../../pull/9). Exercise a second maintainer account in [#14](../../pull/14) and connect their agent in [#13](../../pull/13). Verify the owner can recover work in [#15](../../pull/15).
- **Get the compiler hosted.** Start [#1](../../pull/1), [#2](../../pull/2), [#3](../../pull/3), [#4](../../pull/4), [#5](../../pull/5) together. Use [#35](../../pull/35) to get an isolated publisher installation while the compiler and workspace teams work. The decisive test is [#36](../../pull/36). An agent changes a real compiler routine and its child generates another revision, with an independent rebuild of both.
- **Close the audit.** Start [#19](../../pull/19), [#20](../../pull/20), [#24](../../pull/24), [#25](../../pull/25) immediately. Track the remaining [audit](docs/Prism-Console-Audit-1.51.0.md) cases in the tables below. Feed the observed results to [#27](../../pull/27), [#28](../../pull/28).
- **Prepare release evidence.** Start the reviewer and witness work against the local candidate while publisher access is arranged. Close the runtime and authoring findings in [#8](../../pull/8), standards in [#32](../../pull/32) and capabilities in [#33](../../pull/33). Verify the combined distribution in [#34](../../pull/34).

## Work in an existing PR

1. Claim the PR in a comment. With repository write access, run `gh pr checkout <number>` from the clone. Confirm the branch matches the row below.
2. Commit the implementation and checks on that branch and push to the same PR. Use the linked source pointers and acceptance scenarios to test both success and refusal paths.
3. Record what ran, the candidate digest, observed outcomes, and whether the run used a fixture or a publisher environment. Keep credentials, private drafts and account records out of public evidence. Check each original **Acceptance** item in the PR description when verified. Mark the PR ready for review.

### How a task merges

GitHub checks the contributor build and staging regressions. Someone with repository write access must verify all three scenarios against the current revision, including any required independent review or publisher run. Use `gh pr view NUMBER --json headRefOid --jq .headRefOid` to get the full commit ID. Post one PR comment using this format, replacing every placeholder with the actual result or a public evidence link.

```text
/accept FULL_COMMIT_ID
1. First scenario result and evidence
2. Second scenario result and evidence
3. Third scenario result and evidence
```

The **Prism task acceptance** status links to that comment. The check verifies the original checklist, a change outside the starter documents, the commit ID, reviewer access and the presence of all three results. The reviewer is responsible for their accuracy. Pushes, edits to the PR description and returning to draft require fresh verification. A writer can comment `/hold` while a merge is pending.

A valid verification comment on a ready task enables native auto-merge. When both required checks pass and GitHub reports no blockers, auto-merge squashes the task into `main` and GitHub deletes its branch. This does not sign or publish a Prism release.

The 40 original migration tasks and three follow-ups use the branches below. For unrelated PRs from forks, a repository writer can post `/accept FULL_COMMIT_ID` after review to satisfy the task status. Those PRs are outside automatic enrollment.

The **Inputs** column identifies results needed for integration. Work can start before those results arrive. A dash means the task has no prerequisite PR. The [bootstrap decision](BOOTSTRAP.md#remaining-work-and-release-decision) defines the release checks. Preview performance can ship independently.

## Bootstrap coverage

| Bootstrap requirement | Where to verify completion |
|---|---|
| 1. Governed self-generation | [#1](../../pull/1), [#5](../../pull/5), [#6](../../pull/6), [#8](../../pull/8), [#35](../../pull/35), [#36](../../pull/36) cover the frozen boundary, new definitions, executable targets, admission and hosted replay. |
| 2. Durable editing and Testnets | [#9](../../pull/9), [#13](../../pull/13), [#15](../../pull/15), [#16](../../pull/16), [#17](../../pull/17), [#18](../../pull/18) cover separate accounts, cold recovery, two running versions, contention and replacement. |
| 3. Audit and journeys | [#6](../../pull/6), [#19](../../pull/19) cover the four original failing inputs. [#10](../../pull/10), [#11](../../pull/11), [#12](../../pull/12), [#13](../../pull/13), [#16](../../pull/16), [#22](../../pull/22), [#23](../../pull/23), [#29](../../pull/29), [#30](../../pull/30) cover J-26 through J-33 and MJ-38. [#27](../../pull/27), [#28](../../pull/28) collect all 37 browser and 49 machine journeys plus reviewed additions. |
| 4. Independent release evidence | [#26](../../pull/26), [#31](../../pull/31), [#32](../../pull/32), [#33](../../pull/33), [#34](../../pull/34) bind verdicts, 36 standards profiles and 11 capability checks to the final distribution. |
| 5. Deployment and migration | [#30](../../pull/30), [#37](../../pull/37), [#38](../../pull/38) cover staging, activation, recovery, approval and fresh readback. [#14](../../pull/14), [#39](../../pull/39), [#40](../../pull/40) transfer administration, work tracking and operations to Prism. |

## Runtime and compiler

| PR | Task | Branch | Inputs |
|---|---|---|---|
| [#1](../../pull/1) | Freeze and independently verify the evaluator, assembler and host interface | `migration/runtime-boundary` | — |
| [#2](../../pull/2) | Generate browser interactions from editable Prism models | `migration/browser-models` | — |
| [#3](../../pull/3) | Generate edge routing and request decisions from the same models as MCP | `migration/edge-models` | — |
| [#4](../../pull/4) | Make release preparation and signing decisions editable and verifiable | `migration/release-models` | — |
| [#5](../../pull/5) | Authorize new compiler services, types and dependencies inside Prism | `migration/compiler-authoring` | — |
| [#6](../../pull/6) | Compile the selected graph and verify every executable artifact role | `migration/compile-targets` | [#1](../../pull/1) |
| [#7](../../pull/7) | Reuse verified inputs while editing and recompute the complete release | `migration/preview-reuse` | — |
| [#8](../../pull/8) | Prove runtime completeness and graphical authoring to the publisher | `migration/runtime-admission` | [#1](../../pull/1), [#2](../../pull/2), [#3](../../pull/3), [#4](../../pull/4), [#5](../../pull/5), [#6](../../pull/6) |

## People, workspaces and Testnets

| PR | Task | Branch | Inputs |
|---|---|---|---|
| [#9](../../pull/9) | Connect the publisher directory and OAuth grant store to hosted workers | `migration/publisher-identity` | — |
| [#10](../../pull/10) | Complete account enrollment and persisted onboarding progress (J-30) | `migration/enrollment` | [#9](../../pull/9) |
| [#11](../../pull/11) | Publish a profile and verify field visibility across accounts (J-31) | `migration/profile-privacy` | [#10](../../pull/10) |
| [#12](../../pull/12) | Verify real provider linking, unlinking and fresh login (J-32) | `migration/provider-link` | [#9](../../pull/9), [#10](../../pull/10) |
| [#13](../../pull/13) | Connect and revoke a contributor’s agent through hosted MCP (J-33) | `migration/mcp-delegation` | [#9](../../pull/9), [#10](../../pull/10) |
| [#14](../../pull/14) | Enroll independent founding maintainers under UOR Foundation stewardship | `migration/foundation-membership` | [#9](../../pull/9), [#10](../../pull/10) |
| [#15](../../pull/15) | Recover private edits and compiler history from the publisher ledger | `migration/private-revisions` | [#9](../../pull/9) |
| [#16](../../pull/16) | Resume sealed agent workflows across HTTP and MCP (MJ-38) | `migration/flow-resume` | [#15](../../pull/15) |
| [#17](../../pull/17) | Run two named Testnets and replace an obsolete instance from Prism | `migration/testnet-lifecycle` | [#15](../../pull/15) |
| [#18](../../pull/18) | Protect Testnet selection, builds and runs against stale or competing writes | `migration/testnet-concurrency` | [#15](../../pull/15) |

## Audit and observable user journeys

| PR | Task | Branch | Inputs |
|---|---|---|---|
| [#19](../../pull/19) | Apply one admission decision to raw inputs through signed submission | `migration/admission-parity` | — |
| [#20](../../pull/20) | Preserve every typed operation through Studio edits and signing | `migration/studio-types` | — |
| [#21](../../pull/21) | Resolve and verify two independent OS identity projections | `migration/cross-os-identity` | [#9](../../pull/9) |
| [#22](../../pull/22) | Publish private personal Prisms without modifying the system workspace (J-27) | `migration/personal-publish` | [#10](../../pull/10), [#15](../../pull/15) |
| [#23](../../pull/23) | Verify and launch a personal app against its exact receipt (J-28) | `migration/personal-launch` | [#22](../../pull/22) |
| [#24](../../pull/24) | Bind every built-in action to an observable intent contract | `migration/intent-contracts` | — |
| [#25](../../pull/25) | Report the observed outcome of every copy action | `migration/clipboard` | — |
| [#26](../../pull/26) | Derive one complete Testnet verdict for UI, SCM and telemetry | `migration/testnet-verdict` | [#24](../../pull/24) |
| [#27](../../pull/27) | Run the complete browser journey inventory on the proposed bytes | `migration/browser-journeys` | [#6](../../pull/6), [#10](../../pull/10), [#11](../../pull/11), [#12](../../pull/12), [#13](../../pull/13), [#16](../../pull/16), [#20](../../pull/20), [#21](../../pull/21), [#22](../../pull/22), [#23](../../pull/23), [#24](../../pull/24), [#25](../../pull/25), [#26](../../pull/26), [#29](../../pull/29), [#30](../../pull/30) |
| [#28](../../pull/28) | Replay the full machine journey inventory through fresh MCP sessions | `migration/machine-journeys` | [#13](../../pull/13), [#15](../../pull/15), [#16](../../pull/16), [#18](../../pull/18), [#19](../../pull/19), [#24](../../pull/24), [#26](../../pull/26) |

## SCM and independent release evidence

| PR | Task | Branch | Inputs |
|---|---|---|---|
| [#29](../../pull/29) | Submit and review independent contributors’ patchsets in Prism (J-26) | `migration/collaborative-scm` | [#4](../../pull/4), [#14](../../pull/14), [#15](../../pull/15), [#19](../../pull/19) |
| [#30](../../pull/30) | Stage the complete browser-built bundle and kernel head from MCP (J-29) | `migration/release-handoff` | [#4](../../pull/4), [#6](../../pull/6), [#15](../../pull/15), [#19](../../pull/19) |
| [#31](../../pull/31) | Recover and independently rebuild a release from private Prism references | `migration/independent-review` | [#1](../../pull/1), [#9](../../pull/9), [#15](../../pull/15) |
| [#32](../../pull/32) | Generate a catalog-bound standards witness for the exact candidate | `migration/standards-witness` | [#31](../../pull/31) |
| [#33](../../pull/33) | Prove all advertised capabilities and issue the Rank 27 transcript | `migration/capability-transcript` | [#8](../../pull/8), [#31](../../pull/31) |
| [#34](../../pull/34) | Bind final evidence, verify the sealed bytes and rerun admission | `migration/release-evidence` | [#26](../../pull/26), [#27](../../pull/27), [#28](../../pull/28), [#29](../../pull/29), [#30](../../pull/30), [#31](../../pull/31), [#32](../../pull/32), [#33](../../pull/33) |

## Hosted operation and migration

| PR | Task | Branch | Inputs |
|---|---|---|---|
| [#35](../../pull/35) | Bootstrap a recoverable publisher Testnet from the live 1.51.0 installation | `migration/publisher-bridge` | [#1](../../pull/1), [#9](../../pull/9) |
| [#36](../../pull/36) | Replace an inherited compiler routine and generate two hosted revisions | `migration/hosted-self-generation` | [#5](../../pull/5), [#6](../../pull/6), [#13](../../pull/13), [#15](../../pull/15), [#17](../../pull/17), [#18](../../pull/18), [#31](../../pull/31), [#35](../../pull/35) |
| [#37](../../pull/37) | Rehearse activation, failed deployment recovery and rollback on the publisher | `migration/publisher-rehearsal` | [#17](../../pull/17), [#18](../../pull/18), [#34](../../pull/34), [#35](../../pull/35), [#36](../../pull/36) |
| [#38](../../pull/38) | Submit the artifact-backed release for signature and verify stable activation | `migration/stable-release` | [#29](../../pull/29), [#34](../../pull/34), [#37](../../pull/37) |
| [#39](../../pull/39) | Manage the team’s work, review and handoff inside Prism | `migration/prism-work-queue` | [#13](../../pull/13), [#14](../../pull/14), [#15](../../pull/15), [#29](../../pull/29) |
| [#40](../../pull/40) | Move project administration and day-to-day operations to Prism | `migration/prism-cutover` | [#14](../../pull/14), [#16](../../pull/16), [#36](../../pull/36), [#38](../../pull/38), [#39](../../pull/39) |

## Migration follow-ups

| PR | Task | Branch | Inputs |
|---|---|---|---|
| [#45](../../pull/45) | Enforce complete, ordered release inventories in Prism admission | `migration/staging-inventory` | [#19](../../pull/19), [#30](../../pull/30), [#38](../../pull/38) |
| [#46](../../pull/46) | Verify a new account gains effective Foundation maintainer access | `migration/founding-access` | [#10](../../pull/10), [#13](../../pull/13), [#14](../../pull/14), [#29](../../pull/29), [#35](../../pull/35) |
| [#48](../../pull/48) | Admit full-size Prism releases through a compact staged inventory | `migration/compact-inventory` | [#45](../../pull/45), [#30](../../pull/30), [#38](../../pull/38) |

## Release and cutover

The [1.52.0 review draft](build/dispatch-model/build/prism-1.52.0-scm-review.json) records a graph change. Installing the runtime requires the staged bundle and kernel head, independent evidence on the final bytes and maintainer approval. Use [#35](../../pull/35) for the initial publisher environment and [#37](../../pull/37) for final rehearsal. Once the hosted loop works, use Prism to complete the remaining changes.

Move open work and decisions into the Foundation workspace in [#39](../../pull/39). Complete [#40](../../pull/40) when a second maintainer can administer access, operate the service, recover it and deliver a change with the external forge unavailable. After cutover, this repository is a non-authoritative mirror of approved public content.
