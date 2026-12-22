# Foundation membership, governed roles and revoked-grant readback (PR #14)

Work branch: `migration/foundation-membership`. Branch base: `1b866f4` (acceptance document on
predecessor `b7ad380`). Candidate: `build/dispatch-model/build/handoff-files-child.json`, SHA-256
`197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`.

Environment: Node.js 22.23.4, native and portable Wasm kernels, local Chromium (`/usr/bin/google-chrome`,
headless) and an isolated fixture publisher directory, account ledger and Rekor ledger. **This is a
fixture run, not a hosted publisher directory, production release or publisher-signed deployment.**
Only redacted fixture subjects, public resource URIs and digests are recorded below. No private keys,
bearer tokens, provider tokens, drafts, emails or personal contact data are recorded.

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
node --max-old-space-size=1900 tests/foundation-membership-review.mjs
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/handoff-files-child.json
```

`first-build.mjs` still emits child SHA-256 `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`;
staging passes 86 native and 86 portable independent checks.

## Acceptance 1 — model approval, role changes and removal across sibling namespaces and hosted console

Two governed releases were proposed, approved and promoted through the release queue; no direct
workspace mutation was used for assignments.

| Release | Proposed by | Operations | Approval | Result |
|---|---|---|---|---|
| R1 `Founding stewardship and sibling role bindings` | `uor://afflom` | 3 organizations + 6 governed role bindings | second maintainer session B in hosted console | promoted v1.53.0, revision `6312ead9432cdcd5806fd063fc5a81e8d0f6ba73f0bc8e6ddef102975939ac2c` |
| R2 `Enroll third member and update sibling roles` | second maintainer session B | 6 governed role bindings | `uor://afflom` | promoted v1.54.0, revision `36a75132426a3a057afce5ff825e0f40f6fd56a955d20548a96682e17a0c7716` |

R1 candidate `3f28651b144fe93c78602c24d5b2933b13e58241514bb6fb835fddaece8f733a231f68ccf12cb494`
(`blake3:5f027a42c69afc1458bff75e24b32d7cca9b583b859629687ec46e644b60969c`) was opened in the
hosted console preview `/?candidate=<candidateUuid>#scm`. The rendered preview showed 10 operations (9
governed operations plus the bound Testnet telemetry record), the queue showed `quorum=0/1` and
`ops=10`, and signing from the rendered `#scm-sign-top-btn` produced:

`Promoted v1.53.0 (logIndex=4456000008, uuid=3f28651b144fe93c643fac6e47a6152b4541212d44322d8fea0d43c1816aa794e725568992b3f476)`

Console request sequence: `releaseSigningPayloads` → `prepareReleaseApprovalStatement` →
`submitReleaseSignature` → `preparePromotionStatement` → `deployApprovedRelease`, all HTTP 200, with
zero page errors. R2 candidate `3f28651b144fe93c911236827d933046f2df3977151ee1b6659772f94295711616a836e4293bb669`
(`blake3:2712bb7deec511eec5ec46ecc20e864f0407d8bcc307d48b590f3e5fd8cb2e77`) was approved by
`uor://afflom` (`approvalUuid 3f28651b144fe93c041ae9f75323ac8684e26328209fc03354f6614a7542af94f976b4f375ce6d58`,
`promotionUuid 3f28651b144fe93cb81d81574e5d53edab2a360be9739c53a768ff510aa49208dc5042d2c4e2529e`).

Role changes and authority removal across sibling namespaces and their parts:

- `uor://uor.foundation`, `uor://uor`, and `uor://prism` all name `uor://uor.foundation` as
  organization steward (public visibility). Public unauthenticated `{ organizations }` equals the
  authenticated records for all six fixture sessions (maintainer A, maintainer B, member, third,
  contributor, outsider).
- `uor://afflom` holds `steward` on `uor://uor.foundation` and its `uor://uor.foundation/prisms/scm`
  part (R2 changes the part binding from `maintainer` to `steward`).
- The second maintainer holds `maintainer` on all three sibling roots: `uor://uor.foundation`,
  `uor://uor`, and `uor://prism`.
- Member `sha256:fa4da062b60373a1` changes from `operator` to `viewer` on `uor://uor` (operator
  authority removed through governed demotion).
- New member `sha256:69bc7653ef8b4d59` is enrolled by R2 with `contributor` on
  `uor://uor.foundation`, `operator` on `uor://prism`, `operator` on the `uor://uor/prisms/patterns`
  part, and `viewer` on the `uor://prism/prisms/shell` part.
- Fresh authenticated `whoAmI.roleBindings` equals `{ roleBindings }` for each session; anonymous
  `{ roleBindings }` returns HTTP 401. Portable cold readback reconstructs the same v1.54.0 revision,
  organizations, role bindings and promoted proposals on both engines.

## Acceptance 2 — second maintainer enrollment, review/approval quorum and record agreement

Two independent disposable maintainer keys and sessions:

| Session | Subject | Directory certificate | Governed actions |
|---|---|---|---|
| A | `uor://afflom` (founding human steward) | maintainer | proposed R1; approved R2 |
| B | `sha256:ccca594a0f306622` | maintainer | reviewed, approved and promoted R1 in hosted console; proposed R2 |

- R1 approvals: second maintainer B in the hosted console. The queue showed `quorum=0/1` before
  signing; the console receipt recorded `approverUri` matching session B, `approved: true`,
  `readyToPromote: true`, and promotion `Promoted v1.53.0`. Preparing the promotion before approval
  returned `Approval required`.
- R2 approvals: `uor://afflom` signed the approval and promotion; second maintainer B proposed R2.
- Non-maintainer approval attempts (`contributor`, enrolled `member`, and `third` fixture sessions)
  all returned HTTP 403 with `Authority required`.
- Enrollment of another member: `third` self-enrolled its own account key in the account ledger; the
  second maintainer proposed R2 assigning the `third` member's foundation, sibling and part roles.
  Fresh readback shows `third` with `roleBindings` matching R2, `isMaintainer: false`, and approval
  denied with `Authority required`.
- Actual authority and organization records agree: after R1 and R2 the public organization query,
  all authenticated organization queries, the workspace revision/version, and role-binding readbacks
  agree on native and portable cold workers. The static `/mcp-snapshot.json` remains the build-time
  zero-state snapshot and redacts `roleBindings` to `[]`.

Redacted role-binding readback after R2 (`subject` digests for fixture identities):

| Subject digest | Resource URI | Role |
|---|---|---|
| `uor://afflom` | `uor://uor.foundation` | `steward` |
| `uor://afflom` | `uor://uor.foundation/prisms/scm` | `steward` |
| `sha256:ccca594a0f306622` | `uor://uor.foundation`, `uor://uor`, `uor://prism` | `maintainer` |
| `sha256:fa4da062b60373a1` | `uor://uor` | `viewer` |
| `sha256:69bc7653ef8b4d59` | `uor://uor.foundation` / `uor://prism` / `uor://uor/prisms/patterns` / `uor://prism/prisms/shell` | `contributor` / `operator` / `operator` / `viewer` |

## Acceptance 3 — responsibility separation, self-promotion refusal and removal propagation

### Redacted authority matrix

| Responsibility | Model rank (`access.roleRank`) | Authority source in fixture | Can submit ordinary proposal | Can approve/promote release | Privileged role assignment / self-promotion | Observed |
|---|---|---|---|---|---|---|
| contributor (`sha256:ee7b97ee5cd2e4dd`) | 2 | directory certificate `contributor`, no governed binding | yes (200) | no (403 `Authority required`) | no; self-promotion to `operator` refused 403 `RESOURCE_SCOPE_UNAUTHORIZED: uor://uor.foundation` | ordinary proposal prepared; unrelated private profile 403; approval refused |
| operator (delegated agent of member) | 3 | account agent `role: operator`, scope owner personal namespace | yes (200 ordinary proposal) | no; approval signature refused 401 `Unissued or revoked UOR Prism ID` | no; privileged self-promotion assignment cannot be submitted (401 `Unissued or revoked UOR Prism ID`) | reads owner private profile 200; unrelated private profile 403 `UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN`; revocation -> anonymous, private reads 401 |
| maintainer (session A/B) | 4 | directory certificate `maintainer` | yes | yes (R1 console, R2 API) | yes; governed role bindings succeed; top rank has no higher self-promotion | proposed/approved/promoted R1/R2 |
| steward (`uor://uor.foundation` org / `uor://afflom` human) | 4 | organization `steward` field + `steward` role binding for `uor://afflom` | yes | yes (`uor://afflom` approved R2) | records organizational stewardship on foundation and scm part | `uor://afflom` proposed R1 and approved R2; sibling organization records name `uor://uor.foundation` steward |

`access.roleRank` maps `steward` and `maintainer` to the same top rank (4); in this baseline their
responsibilities are distinguished by the organization/human steward records and bindings versus the
directory maintainer certificate and release-approval actions. Contributor, operator and maintainer
capabilities are distinct in the observed submission, approval, self-promotion and delegated-scope
outcomes above.

Direct self-promotion refusals: contributor to `operator` on `uor://uor.foundation` (403
`RESOURCE_SCOPE_UNAUTHORIZED: uor://uor.foundation`); member operator-binding to `maintainer` on
`uor://uor` (403 `RESOURCE_SCOPE_UNAUTHORIZED: uor://uor`); third operator-binding to `maintainer` on
`uor://prism` (403 `RESOURCE_SCOPE_UNAUTHORIZED: uor://prism`).

### Delegated session isolation and removal propagation

- Member profile is private; outsider profile is private. The delegated operator agent reads its
  owner's private profile (200) and is denied the unrelated outsider profile (403
  `UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN`). The outsider contributor session is also denied the
  member private profile (403).
- After revoking the agent in the member account update, fresh readback shows the agent token
  `authenticated: false`, `role: anonymous`; `{ userAgents }` returns 401; private profile read returns
  401. The owner still reads its own private profile (200), and the unrelated outsider profile remains
  withheld (403). The revocation is durable on cold native and portable workers.

### Fresh readback of a revoked grant (cold native and portable workers)

| Revoked fixture grant | whoAmI readback | Governed state readback | Approval/delegated result |
|---|---|---|---|
| member directory certificate (`sha256:fa4da062b60373a1`) | authenticated, role changes `contributor` -> `member`, `isMaintainer: false`, personal scope only | workspace remains v1.54.0 revision `36a751...`; public and authenticated org records agree; viewer binding remains recorded; delegated agent still revoked | agent `userAgents` 401 on both engines |
| maintainer certificate for session B (`sha256:ccca594a0f306622`) | authenticated, role `member`, `isMaintainer: false`, personal scope only | governed promotions it signed are no longer effective: workspace falls back to v1.52.0 initial revision `daafc388...`; organization name reverts to `uor.foundation`; visible roleBindings `[]` | new candidate approval signature refused 401 `Unissued or revoked UOR Prism ID` on both engines |

## Limits

- Publisher directory, account ledger, Rekor ledger and hosted console are isolated fixtures; the
  hosted console is served by the bundle locally through Chromium route interception.
- The governed operation vocabulary has `upsert_role_binding` and no delete binding operation; role
  authority removal is exercised by governed `operator` -> `viewer` demotion plus publisher-directory
  certificate revocation and delegated-agent revocation. The viewer binding record itself remains.
- No hosted publisher admission, signature or production activation is claimed.
