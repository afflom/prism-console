# Verify a new account gains effective Foundation maintainer access (PR #46)

Work branch: `migration/founding-access`. Branch base: `13feb6d`.
Candidate: `build/dispatch-model/build/handoff-files-child.json`, SHA-256
`197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`
(kernel SHA-256 `e60b1251eb3fd632fb8f0bcc54691e4217d5228b8e94ba9f4c8d6f3cbc60896c`, version `1.52.0`,
admission kernel `7.9.0`).

Environment: Node.js 22.23.4, native and portable Wasm engines, local Chromium
(`/usr/bin/google-chrome`, headless) and an isolated fixture publisher directory, account/Rekor
ledger and hosted console. **This is a fixture rehearsal, not a hosted publisher installation,
production enrollment or stable promotion.** Only redacted fixture subject/key fingerprints,
governed role records and digests are recorded below; raw directory contents, credentials, private
references and personal information are excluded. The captured redacted report is
[`founding-access.json`](founding-access.json).

## Reproduce

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
node --max-old-space-size=1900 tests/founding-access-review.mjs
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/handoff-files-child.json
```

`first-build.mjs` keeps child SHA-256 `197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd`;
staging passes 86 native and 86 portable independent checks. The review writes
`build/founding-access-report.json` and refuses 29 altered copies of the report.

## Supported publisher process and missing operation

The publisher recognises a maintainer through the private `PRISM_DIRECTORY` certificate directory
bound to the worker, not through the account ledger role or governed role bindings. A newly enrolled
account has `role: "member"` and `isMaintainer: false` until the directory contains an active
`maintainer` certificate for **its own enrolled subject and public key**.

- **Supported transition:** the authorized publisher operator/steward updates the private
  `PRISM_DIRECTORY` binding to add a `maintainer` certificate (`issuer: "uor://uor.foundation"`,
  `revoked: false`) for the same subject and public key, and the worker is rebound/a fresh session
  reads the updated binding. The member keeps the same account and key (key fingerprint unchanged).
- **Governed records:** maintainer-approved `upsert_role_binding` releases add the namespace/part
  roles (`uor://uor.foundation`, `uor://uor.foundation/prisms/scm`, `uor://uor`,
  `uor://uor/prisms/patterns`, `uor://prism`, `uor://prism/prisms/shell`), which reconcile the
  governed records with actual authority.
- **Observed runtime gap:** the candidate's served operation vocabulary (18 operations) and published
  tools contain no operation that writes publisher-directory certificates. The steward/operator
  directory update is therefore an explicit private publisher handoff, not an in-Prism call. This is
  recorded as `inPrismDirectoryWriteOperation: false` and `directoryOperationAbsent: true`.
- **Handoff with #35:** afflom owns the publisher installation/receipt verification and private
  ledger header comparison for #35. This fixture rehearsal retains the enrollment and steward
  workflow; no hosted installation receipt or `x-prism-ledger` header observation is claimed. The
  operator must still provision the hosted slot and the steward must independently approve the
  member; authority is never inferred from an installation receipt.

## Acceptance 1 — fresh account before approval

A fresh account was enrolled through Prism with its own Ed25519 key in an account-ledger-only
identity (`uor1-ed25519-sovereign`). The initial directory contained only the founding steward's
certificate; the test explicitly asserted no certificate or maintainer role was preassigned to the
new account.

| Observation | Value / result |
|---|---|
| Enrolled account subject digest | `sha256:18bf6a3cf9ae7eb7` |
| Key fingerprint (unchanged before/after) | `sha256:ab84e044fd70732c1ac304305e7e425a2bda361c7b0887112e7adb4d4158e58b` |
| Enrollment role / onboarding state | `member` / `IdentityBound` |
| Initial effective permissions | `authenticated: true`, `role: member`, `isMaintainer: false`, `isDelegatedAgent: false`, `authorizedResourceCount: 1`, `personalScopeOnly: true`, `roleBindings: []`, `directoryCertificate: false`, `canApproveRelease: false`, `canAssignPrivilegedRole: false` |
| Self-promotion attempt (`upsert_role_binding` to maintainer) | prepare 200; signed submission refused **401** `-32001` `Unissued or revoked UOR Prism ID`; `admitted: false`; 0 ledger writes; workspace unchanged |
| Release approval attempt before approval | prepare 200; signed submission refused **401** `-32001` `Unissued or revoked UOR Prism ID`; `approved: false`; proposal remained `ready_to_sign`; 0 ledger writes |

A certificate for the **same subject but a different public key** did not confer authority on the
account's key: readback remained `authenticated: true`, `role: member`, `isMaintainer: false`
(other key fingerprint `sha256:0ad01bf0fbae7f0b1c1649b1732ca0fc7b4a00e1d0782d8f45df34d94c58d55e`).

## Acceptance 2 — steward approval, fresh session and governed authority

The authorized founding steward (`uor://afflom`, approver key fingerprint
`sha256:f6dba4403510c98eeea830315b5aa4828f12793688a004d2790ffe7bd47b1717`) updated the fixture
private directory binding for the same subject and key. Signed approval receipt:

- type `prism.publisher.directory-approval.v1`, action `add-maintainer-certificate`, scope
  `isolated-fixture-publisher-directory`, approvedBy `uor://afflom`, issuer `uor://uor.foundation`
- receipt canonical digest: SHA-256 `14b0a3ce2e5a427cf9e18685d20234b5d1d8f33d2525c06d63dedd8231524c70`,
  BLAKE3 `blake3:909a5a793c6f210159e2fcb290fb1ec9036bf1a648d9f06551374dc3b4657bad`;
  certificate fingerprint `3473f575b771772634e9a016d87e3ba23db46b3604b48d5343483b883fb896ab`;
  signature verified by the steward key
- fresh cold native and portable sessions reopened the same account and key:
  `authenticated: true`, `role: maintainer`, `isMaintainer: true`, same subject digest/key
  fingerprint, `roleBindings: []` before governed role bindings.

### Governed releases and hosted console

| Release | Proposed by | Approved / promoted by | Result |
|---|---|---|---|
| R1 `Founding stewardship and maintainer bindings` | founding steward `uor://afflom` | new maintainer (`sha256:18bf6a3cf9ae7eb7`) in local Chromium hosted console | promoted `1.53.0`, revision `3ed774e918ab6f01b5bf8cb296fdce723891d760749a01957fa1f8fe6eff2b73`; candidate `3f28651b144fe93cb93b6aaed55f9872422338dd9a5c6a98e6077586fdb5e577b76cf71a497ee9e8`, release kappa `blake3:10fe729fbcd00701cd31c9a884c57ac27f921e5cf91641476fe3154b49fe1e6f`; approval `3f28651b144fe93c242e14c6b46d04a61cac5b3d0c67c2ebcdfbc59704eb95ac45eee01a51c5a447`; promotion `3f28651b144fe93ca0bdc60cd52a6a9d33d9aef9a1a79c529cf9b2670ccbd94784c11cf5af348546` |
| R2 `Enroll another member across foundation namespaces` | new maintainer (`sha256:18bf6a3cf9ae7eb7`) | approved by founding steward `uor://afflom`; promoted by new maintainer | promoted `1.54.0`, revision `d50a2036708373e56b1da192a7fde8eeb1b387bfb7c918783b899a6e396e9517`; candidate `3f28651b144fe93c87dcaf57a5879d08908277c15a5add89fd5b3e6993d039476e71fa581374bca1`, release kappa `blake3:11f04e77dc573a31b457cf13af6d799235b91b655e202152c8f20a049d31473f`; approval `3f28651b144fe93ca5f826ced71b25a60846ca7b572ce3a677a6035125d4ac53b6923eca406b8e65`; promotion `3f28651b144fe93c6090506ea8a6725f1f7dc5abdf20577bceab89055a7c3547f1c5d91410bec83d` |

- R1 console preview showed 14 operations (13 governed operations + bound Testnet telemetry),
  matched the candidate revision header, displayed `quorum=0/1`, and signing produced
  `Promoted v1.53.0 (logIndex=4456000006, …)` with the five expected requests
  (`releaseSigningPayloads`, `prepareReleaseApprovalStatement`, `submitReleaseSignature`,
  `preparePromotionStatement`, `deployApprovedRelease`) all HTTP 200 and zero page errors.
  Promotion before approval was refused with `Approval required`.
- After R1 the new maintainer's fresh readback was `role: maintainer`, `isMaintainer: true`,
  `authorizedResources: []`, with `whoAmI.roleBindings` and `{ roleBindings }` agreeing on
  `maintainer` for `uor://uor.foundation`, `uor://uor.foundation/prisms/scm`, `uor://uor`,
  `uor://uor/prisms/patterns`, `uor://prism` and `uor://prism/prisms/shell`.
- Public organizations (`UOR Foundation`, `UOR`, `Prism`, steward `uor://uor.foundation`, public
  visibility) equal the authenticated organization query for all fixture sessions and both sibling
  cold readbacks. Effective rights confirmed: release maintenance and member enrollment across all
  three sibling namespaces and their parts, including console approval (`canMaintainReleases`,
  `canEnrollMembers`, `hostedConsoleAccess` all true).
- R2 enrolled another self-enrolled account without preassigning maintainer authority:
  subject digest `sha256:e0a75c2454d57e50`, key fingerprint
  `sha256:0ad01bf0fbae7f0b1c1649b1732ca0fc7b4a00e1d0782d8f45df34d94c58d55e`, `role: member`,
  `isMaintainer: false`, with governed bindings: `uor://uor.foundation` contributor, `uor://uor`
  contributor, `uor://prism` operator, `uor://uor/prisms/patterns` operator,
  `uor://prism/prisms/shell` viewer. This member's approval attempt was refused (401 `-32001`), and
  self-promotion was refused (401 `-32001`) with zero ledger writes and unchanged workspace. Final
  cold native and portable sessions reproduce both accounts' role bindings, organizations and
  workspace `1.54.0` / `d50a2036…`.

## Acceptance 3 — delegated MCP agent, contribution compile and grant limits

The new maintainer authorized a separate OS-process MCP agent using
`@modelcontextprotocol/sdk` 1.32.2 (`prism-delegation-client.mjs` with an empty environment); the
agent generated its own disposable key and received the owner's grant:

- grant: alias `builder`, role `contributor`, `revoked: false`; distinct agent subject digest
  `sha256:e1789d46b0046dba`, agent key fingerprint `sha256:6525c87937ddd4271622533297f48c6fac2e9af1987e15f5dc07f39db49305ba`
  (disposable process key for the captured run); owner fingerprint
  `sha256:ab84e044fd70732c1ac304305e7e425a2bda361c7b0887112e7adb4d4158e58b` is distinct.
- `who_am_i`: `authenticated: true`, `role: contributor`, `isDelegatedAgent: true`,
  `isMaintainer: false`, owner matches the approved maintainer, `authorizedResourceCount: 1`,
  personal owner scope only.
- **Contribution compile:** agent called `prism_compile` (`compile_wasm`) on a private 12-facet
  Prism contribution and produced a 436-byte portable contribution:
  `compiled: true`, `conforms: true`, `portableOpcodesOnly: true`, `zeroForbiddenOpcodes: true`,
  model kappa `blake3:fcb065b9535cb1275c1e6cf86d1006d34f8d57834c74da0bd2951d94692fa1fa`,
  Wasm SHA-256 `18c968497f3cc850a67d66bcf8b74cedc66196d61cc7d201011249bd4985fdc5`,
  Wasm BLAKE3 `blake3:0403167cce6761bd0409b3507ec20d5df2ad8cb5a083e3eec346c4b3ab474748`,
  emission receipt `uor.emission-receipt.v1`.
- **Human signing key separation:** 14 agent HTTP requests were observed; the owner public key,
  bearer and private key never appeared in the agent channel (`humanKeySeen: false`,
  `humanKeyOwnerOnly: true`). The owner kept working with its own key and remains maintainer with
  the single active agent listed.
- **Agent refusals (all zero ledger writes):** release approval prepare 200 / submit **401**
  `-32001` `Unissued or revoked UOR Prism ID` (proposal stayed `ready_to_sign`); account update
  raising its role / adding an agent prepare 200 / submit **403** `-32003`
  `UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN` (agents unchanged); privileged role-binding proposal
  prepare 200 / submit **401** `-32001` (workspace unchanged); unrelated private profile read
  **403** `-32003` `UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN`; unrelated workspace read **403**.
- `verifier/founding-access.mjs` independently reviewed the report and refused 29 altered copies,
  including preassigned maintainer authority, accepted self-promotion/approval, unsigned or
  wrong-key directory approval, inconsistent cold readback, missing part binding, quorate R2
  bypass, agent maintainer inheritance, human-key sharing, successful agent approval/update/read,
  and leaked directory or raw fixture identifiers.

## Limits and handoff

- Publisher directory, account/Rekor ledger and local Chromium hosted console are isolated fixtures;
  no hosted publisher installation, production enrollment or stable promotion is claimed.
- afflom retains the #35 publisher installation digest and private ledger receipt verification
  (including `x-prism-ledger` comparison); no hosted Testnet receipt or header observation is
  claimed here. The operator still provisions the slot and the steward independently approves the
  member.
- The directory transition is the explicit publisher-operator/steward handoff to the private
  `PRISM_DIRECTORY` binding; the candidate exposes no in-Prism operation that writes directory
  certificates.
- Only redacted fixtures and digests are recorded; raw directory contents, credentials, private
  references and personal information are not in the report.

## Publisher handoff verification

The separate [publisher verifier](../../build/dispatch-model/verifier/founding-access.mjs) accepts canonical installation and observation bytes plus the detached steward signature. Supply the #35 operator receipt digest, the independent reviewer's observation digest, the steward's trusted Ed25519 public key, expected approval sequence and the private #10 enrollment report after checkHostedReport succeeds. Obtain these independently of the worker. Keep the enrollment handles and all signing material out of public evidence.

The verifier matches the [#35 installation request](https://github.com/afflom/prism-console/blob/152c339b/docs/evidence/publisher-installation-request.json) with digest 5ef3fdc3, image f200541f and translator 2f5f35a1. It checks both the subject digest and the key fingerprint against one enrollment on the same ledger. The matching enrollment must come from a retained browser member profile: its `memberProfile` handoff must show `persisted: true`, `reopenedInNewProcess: true`, and a second-process readback with the same handle, key fingerprint and ledger digest, positive ledger response count and zero off-ledger responses. An API-only account or any altered/removed handoff field is refused. Before and after observations must identify different sessions on the same slot, bundle, kernel and ledger, with `slotOpened` equal to `initial` before approval and `reopened` after approval because `openSlot` snapshots the directory at startup.

Each stage stores separate account and effective-role reads. `accountRead` is the GraphQL `userAccount` observation (`source: "graphql.userAccount"`, `found: true`, `role: "member"`, subject digest and key fingerprint) and is not treated as effective authority. `effectiveRoleRead` is the MCP `who_am_i` observation (`source: "mcp.who_am_i"`, `authenticated: true`, `role: "member"` before and `"maintainer"` after, `isMaintainer: false` then `true`; `isDelegatedAgent` must be false or omitted, since the maintainer reply may omit it). GraphQL `userAccount.role` stays `member` in both stages. The steward signs the canonical approval fields including installationSha256 and sequence, excluding digest and signatureVerified. The verifier authenticates this signature and rechecks the original permission, governance, console and delegation assertions. A trusted reviewer still needs to observe the workflow and independently authenticate the report digest.

The #10 runner creates that retained member profile when run with `--member-profile <empty directory outside the checkout>`; the profile is never deleted, its signing key is never exported, and the report holds only the redacted readback. `observeMemberSession(accountReply, whoReply, enrollment)` collects one member session's separate reads: before reducing either reply, it compares the raw MCP `who_am_i` `uri` with `uor://<enrolled handle>`, the raw `publicKeyRaw` fingerprint with the enrolled key, and the GraphQL `userAccount` handle/key with the same enrollment, and requires the GraphQL role to remain `member`. Run `node tests/founding-publisher.mjs` from build/dispatch-model. The disposable contract test checks both fixed review paths and the separate modeled path, refuses cross-scope, identity, authority, retained-member, separate-read, slot-reopen, origin, receipt, ledger, signature, session and cross-package alterations, and verifies the raw member-session comparison before role reduction. It produces no hosted evidence. The publisher installation, fresh enrollment and steward approval are still outstanding.

An isolated browser rehearsal on the rebuilt `6dec2709` package with a persistent member profile and the same SQLite ledger across a slot reopen collected the before/after session reads in [founding-member-session.json](founding-member-session.json). Before the directory update, MCP `who_am_i` returned `member`/`isMaintainer: false` with `isDelegatedAgent: false`; after adding the member's maintainer certificate and reopening the slot, it returned `maintainer`/`isMaintainer: true` with `isDelegatedAgent` omitted. GraphQL `userAccount.role` stayed `member` in both sessions. Every observed response carried the same ledger header, no writes occurred during the observations, and both stages matched the enrolled handle and key before reduction. This is an isolated fixture session, not a hosted installation or steward approval.

### Replacement package rehearsal

Production `reviewPublisherAccess` stays pinned to the operator-selected package (`OPERATOR_PACKAGE`: request `5ef3fdc3`, image `f200541f`, kernel `da0d052f`, entry `2f5f35a1`). The separate replacement Testnet package is isolated in `REPLACEMENT_PACKAGE` (request `e7f78247`, image `574b3a3e`, kernel `78614c1c`, entry `c24321ab`) and verified only through `reviewReplacementAccess`. `tests/founding-publisher.mjs` builds a canonical replacement receipt and matching #10 enrollment/report, verifies compatibility with `reviewReplacementAccess`, and refuses cross-package calls in both directions. This is an isolated fixture check before any coordinated receipt switch; no production pin, operator request or hosted receipt changes.

### Modeled origin package entry point

`MODELED_PACKAGE` and `reviewModeledAccess` are a separate entry point for the independently reviewed Testnet origin example rebuilt from the reviewed request and image. The package identity is model `8829fb49`, request `4c17b0b1`, image `6dec2709`, kernel `5bd86023`, entry point `aea9b19d` and isolated origin `https://review.test`; the canonical request digest `4c17b0b1` was reproduced from the rebuilt image and `tests/review-origin.json`. Both fixed package entry points (`OPERATOR_PACKAGE` and `REPLACEMENT_PACKAGE`) keep their existing pins and behavior.

The modeled verifier checks the canonical installation receipt against those request/image pins and requires the retained #10 enrollment to carry the same `environment.origin` and `environment.receiptSha256`, in addition to the existing same-ledger, same-image, retained-member and readback checks. The disposable contract test exercises a positive modeled receipt plus refusals for another origin, stable origin, missing origin, another or missing receipt, wrong ledger and cross-package calls in both directions. This is test data only; no live publisher installation, hosted enrollment or steward signature is claimed.

### Verified `#35 → #10 → #46` package handoff

`reviewVerifiedPackageAccess(input, trust)` accepts any independently verified `#35` installation and package via `trust.verifiedPackage` (`origin`, `imageSha256`, `kernelSha256`, `entryPointSha256`, `requestSha256`, `packageManifestSha256`, `slotSha256`, `receiptSha256`, `ledgerSha256`) without adding hardcoded example pins. It checks every installation receipt field and compares `#10`'s `environment.requestSha256`, `packageManifestSha256` and `slotSha256` alongside `origin`, `candidateSha256`, `receiptSha256` and `ledger`, rejecting `*.workers.dev` and stable origins on all modeled paths and rejecting another package's enrollment on the same image (for example issuer runs that share image `9657c765` with distinct request and manifest digests). `OPERATOR_PACKAGE`, `REPLACEMENT_PACKAGE` and `MODELED_PACKAGE` keep their existing pins and behavior; when an enrollment on any of those paths carries package fields, `requestSha256` and `slotSha256` must match the installation and `packageManifestSha256` must be valid 64-hex.

`tests/founding-publisher.mjs` covers a passing `reviewVerifiedPackageAccess` handoff plus 11 refusal cases across mismatched request/manifest/slot on the same image, missing package fields, `*.workers.dev` origins, and mismatched modeled `requestSha256`/`slotSha256`. Test data only; no hosted installation or steward action is claimed.

## Detached steward decision before a gateway restart

Use the verified on-demand #35 package and the retained #10 browser
enrollment. Keep all inputs in the private operator process. The
`change` object contains canonical installationBytes, the current
directory, the enrolled subject and publicKeyRaw. The independent
`trust` object contains the verifiedPackage, installationSha256,
validated enrollment report, trusted stewardKey and next sequence.
The operator serializes directory updates and tracks the sequence across
restarts. Never accept the next sequence or public key from the signer
response.

1. Collect the member observation in the retained profile. Call
   `prepareStewardApproval(change, trust)` and present those exact
   canonical bytes for separate steward review. They bind the installed
   receipt, image, package manifest, member, certificate, old and new
   directory digests and sequence. The signing key stays with the steward.
2. With the current inputs and the detached base64url signature call
   `const applied = await reopenApprovedMember(gateway, change, trust, signature)`.
   The helper rederives the payload, checks the signature, and checks the
   active #35 gateway pins and current directory before reopening. Route
   subsequent requests through `applied.gateway`. A rejected signature
   never invokes reopen. The helper provides no HTTP administration route.
3. Preserve `applied.receipt` as `report.directoryApproval.receipt`.
   Read the same member profile again and complete the governed evidence.
   Use the original detached signature with `reviewVerifiedPackageAccess`
   and the independently pinned completed report. Keep the approval
   inputs, profile and signature private.

Run `node tests/founding-publisher.mjs` from build/dispatch-model. The
disposable test refuses twelve changes before restart, including a second
installation of the same image, a different member key, a stale directory,
a stale worker and an invalid signature. It checks a single successful
replacement and uses its receipt for final review. No steward acted.
