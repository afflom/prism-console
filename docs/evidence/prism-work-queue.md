# In-Prism work queue, cross-account workflow and resumption (PR #39)

Work branch: `migration/prism-work-queue`. Branch base: `7cca0c4`. Candidate:
`build/dispatch-model/build/handoff-files-child.json`, SHA-256
`197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`.

Environment: Node.js 22.23.4, native and portable Wasm kernels, local Chromium and an isolated
fixture ledger. **This is a fixture run, not a hosted deployment.** Identity names are disposable
fixture identities (`uor://alice`, `uor://bob`, maintainers `uor://afflom` and `uor://second`, and
the fresh delegated agent); no credentials, tokens, private drafts or contact data are recorded.

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
node --max-old-space-size=1900 tests/work-queue-review.mjs
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/handoff-files-child.json
```

`first-build.mjs` keeps child SHA-256 `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`;
staging passes 86 native and 86 portable checks.

## Acceptance 1 — modelled work items and provenance

Two work items and two accepted decisions were created and changed only through governed releases
(propose, maintainer approval, promotion), yielding workspace versions 1.53.0 through 1.59.0. Each
work item is a public governed workspace resource with stable Prism identity, scope, dependencies,
owner, acceptance conditions, ordered changes, decisions, evidence and state:

| Item | Stable identity | Scope / dependencies | Acceptance conditions | Final state / owner | Changes |
|---|---|---|---|---|---|
| WORK-1 | `uor://uor.foundation/resources/work-0001` | `uor://uor.foundation`, none | Two-member review recorded; verification evidence linked | `finished`, `uor://alice` | 4 (claim, review-return, edit, review-finish) |
| WORK-2 | `uor://uor.foundation/resources/work-0002` | `uor://uor.foundation`, depends on WORK-1 | Dependency WORK-1 finished; evidence resource linked | `claimed`, `uor://bob` | 4 (unblock, claim, abandon, reassign) |

Evidence resource `uor://uor.foundation/resources/evidence-0001` (`WorkEvidence`, task
`WORK-1`, digest `sha256:eed10991ece8ba3700ceda9144028f327763ca1bf258c0e847b2b6896f5ab4db`,
producer `uor://alice`) is a public governed resource linked from WORK-1.

Accepted decisions: `adr-9101-work-queue-policy` and `adr-9102-work-queue-reassignment` (decision
count 53 -> 55). They record stable-identity and abandonment/reassignment policy via governed ADRs.

Provenance check: all three runtime resources and both decisions were scanned for external http(s)
URLs, git/repository identifiers, bearer credentials, credential/secret keys and callback/webhook
requirements: 0 findings. Negative controls with an external GitHub URL, a bearer credential and a
required callback were each refused by `verifier/work-queue.mjs`.

## Acceptance 2 — two-member task lifecycle, concurrency, abandonment and fresh agent

Governed release sequence (all promoted; candidate and approval receipts recorded in the fixture
report):

| Release | Proposer | Approver | Result |
|---|---|---|---|
| R0 | `uor://afflom` | `uor://second` | Created WORK-1/WORK-2 and `adr-9101-work-queue-policy` |
| R1 | `uor://alice` | `uor://second` | Alice claimed WORK-1; Bob's concurrent claim prepared against the same parent revision was refused with `BASE_REVISION_MISMATCH` (`admitted: false`) |
| R2 | `uor://bob` | `uor://afflom` | Bob reviewed and returned WORK-1 for evidence |
| R3 | `uor://alice` | `uor://second` | Alice edited WORK-1 and attached evidence resource |
| R4 | `uor://bob` | `uor://afflom` | Bob reviewed evidence, finished WORK-1, unblocked WORK-2 |
| R5 | `uor://alice` | `uor://second` | Alice claimed unblocked WORK-2 |
| R6 | `uor://afflom` | `uor://second` | Alice abandoned WORK-2 after session rotation; governed reassignment to Bob preserved history and accepted `adr-9102-work-queue-reassignment` |

- Alice and Bob independently discovered the same public resources before claiming.
- Concurrent claim: both prepared claim statements at the same R0 revision; Alice's was promoted;
  Bob's stale submission was not admitted (`BASE_REVISION_MISMATCH`) and could not overwrite Alice's
  claim.
- Reassignment: WORK-2 carries `abandonment: {member: uor://alice, reason: Session ended before
  completion}` and `reassignment: {from: uor://alice, to: uor://bob, by: uor://afflom,
  decision: adr-9102-work-queue-reassignment}` with all four change records retained.
- Fresh delegated agent session: Bob's `uor://bob/agents/queue-worker` account agent authenticated as
  a delegated agent in a fresh portable kernel, discovered all 3 public resources, resolved WORK-2
  (`state: claimed`, owner `uor://bob`, reassignment decision present), and resolved WORK-1 evidence
  and `finished` state.

## Acceptance 3 — reconciliation and graphical/MCP discovery

- Final public MCP/GraphQL `listResources` agrees exactly for anonymous, member and agent views:
  2 work items (1 finished, 1 outstanding claimed by Bob) + 1 evidence resource; redacted inventory
  and kappas are recorded in `build/work-queue-report.json`.
- Final `resolve_resource` MCP and GraphQL resolveResource return WORK-1 `finished` and WORK-2
  `claimed` with the same owners, dependencies, changes, decisions and evidence.
- Local Chromium opened `#home`, resolved WORK-1 through the rendered address bar (`#home-address-input`
  + `#home-address-submit`) and displayed `WorkItem`, `Prepare release candidate`, `uor://alice` in
  `#browser-stage`; the source view displayed `finished` and the linked evidence URI with proof URI
  matching the work-item URI and zero page errors.
- Portable cold kernel reproduces the same inventory, decisions and workspace revision
  `97cbbbe072ce41f4fcb4f94d3e139269eaa3cfd220efc3c2cdf79cf681fc8d23` (v1.59.0).

## Limits

- Work items, decisions, accounts, delegated agent and release ledger are isolated fixtures; no
  hosted deployment, production release or external repository synchronization is claimed.
- Work items use public governed workspace resources and public evidence/decision references; private
  drafts and credentials are not embedded in the runtime queue payloads.
