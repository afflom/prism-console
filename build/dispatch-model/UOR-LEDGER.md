# Ledger decisions in Prism

The target is a reusable Prism capability. The application at `uor://uor/prisms/ledger-transition` runs in the zero-egress guest. Its input is a state and an event. The guest receives no account, token, session identifier or storage credential. `uor://uor.foundation` is the publishing organization. The release process must preserve that identity while it changes the model.

## What Prism generates

The workflow in [the application replay](tests/transition-machine.mjs) uses the 1.52 model graph, compiler and execution tools. [The assembly replay](tests/ledger-bundle.mjs) checks the emitted UORC frames, including their statements and pre-authentication bytes, independently of the emitter. Application admission covers these five artifacts.

| Artifact | Responsibility |
| --- | --- |
| [Transition graph](models/ledger-transition-app.json) | Declare the accepted order of grant operations and acknowledgments. |
| [Compiled WebAssembly](models/ledger-transition-emission.json) | Evaluate transitions and the acceptance predicate locally inside the runtime. |
| [Genesis policy](models/ledger-genesis.json) | Select the replay authority from an authenticated active release. |
| [Membership policy](models/ledger-membership.json) | Bind current, promoted roles to the enrolled caller. |
| [Record contract](models/ledger-transition.json) | Select one opaque private record, its permitted fields and the operation on it. |

The [graph operation](models/ledger-transition-delta.json) creates only the application. It does not install a kernel, appoint a maintainer or connect the private record effect. The model names the interfaces. The [translator assembler](publisher/ledger/assemble.mjs) integrates the readers and transition in an unsigned candidate. Its source is pinned to the 1.52.0 translator. The published host is unchanged.

## Admission and activation

1. Start replay from the current release resolver’s authenticated, unredacted snapshot. Revalidate the selected activation before and after a read. Each initial reviewer needs approved bindings for the same human, key and role across the three scoped namespaces. Only `pureKappaGenesis.replayRoleBindings` on the approved snapshot is eligible. Ordinary `roleBindings` are excluded because they also affect live resource permissions. The measured 1.52.0 snapshot has no replay field. The synthetic successor used in tests supplies no production authority.
2. Derive subsequent membership from verified promotions. The caller-scoped query requires an authenticated account. Materialized bindings omit the public key, so the verifier checks it against the promoted operations. A later withdrawal supersedes an earlier grant. The signed-in query cannot establish the first reviewer. The runtime must keep replay independent of this query.
3. Select a private record by the session digest. Evaluate the released `oauth.session` rule on the current record within one serializable operation. A grant response may leave the runtime only after the operation commits. Never send a private record to graph validation or the public log. The storage effect must preserve the retention window across restart and partition changes.
4. Review the translator and release assets together. A new release must carry explicit, approved genesis authority and supply the durable record effect. The model, the runtime and actual authority are distinct release inputs. Verify the live identity, workspace, authorization, redemption, rotation, revocation and restart paths after activation.

The reference tests use disposable identities and temporary storage. They demonstrate the guest decisions and the contract for durable operations. They cannot certify an installed target or a live account.

## Retiring the deployment directory

The organization `uor://uor.foundation` owns the appointments. An operator may supply a temporary directory to the released 1.52.0 translator for recovery. Never copy that directory into a release. The [ledger-only build](publisher/ledger/assemble.mjs) selects its authority source at build time. It ignores the deployment directory even when the signed state is missing or stale. The default build still supports recovery.

1. **Establish continuity in Prism.** Use the publisher-approved stable activation to identify the reviewers who can verify the initial history. Keep private enrollment evidence separate from public reviewer bindings. The captured 1.52.0 activation has no such bindings. A staging exercise cannot create them in production.
2. **Verify changes to authority.** Check the approval and promotion against the preceding revision. A historical reviewer can verify earlier decisions after their appointment ends. A new member cannot authorize earlier decisions. Current requests must use the effective role and enrolled key at the active revision. Verify that a second maintainer can act and that a withdrawn key loses access without losing the old history.
3. **Switch the translator.** Rehearse the exact approved activation with the deployment directory absent and with a conflicting value. Check account identity, signed MCP, SCM and revocation. After the ledger-only translator serves those results on the production origin, remove the temporary setting and repeat from a cold start. Never restore revoked roles by reverting to an old directory.

[Offline routing tests](publisher/ledger/self-host.test.mjs) verify signed access and proposal preparation with a simulated successor. The [succession policy](models/ledger-succession.json) and [reference evaluator](verifier/ledger-succession.mjs) have a separate integration boundary. They require complete verified signer records and enrollment observations. Public proposal summaries cannot supply these. The 1.52 guest still shares one directory between historical and current checks. Connect the two checks inside the guest before relying on live rotation. Keep the review artifact out of the running 1.52 deployment.

The [emission test](publisher/ledger/self-host-emission.test.mjs) uses the pinned 1.52 guest offline. It stages the ledger-only translator at the original asset path in five UORC frames, verifies each receipt and has Prism admit a manifest binding the ordered tags to the full source digest. The [receipt](models/ledger-self-host-receipt.json) covers that manifest. Neither staging nor manifest admission approves a release.

## Translator verification

The default candidate re-enters the signed guest for request-scoped reads. It keeps the original directory when one is provided. A verified activation can supply the initial reviewers when that directory is absent. Preview, stale or fallback activations cannot supply them. The grant transaction still requires a trusted, durable record effect. The generated module contains no storage instance, appointment, issuer signing material or test activation.

The 1.52 guest uses one certificate set for replay **and** identity. Naming a reviewer therefore confers authority on that key. Publish only explicitly approved, public reviewer identities with the correct roles. Never derive an appointment from the installation signer or browser profile. A promoted caller's projected certificate is separate and cannot expand the historical signer set. Supporting that caller in OpenID requires a distinct current-member lookup. The initial reviewer path alone cannot onboard the entire team.

Run these commands from the dispatch model directory with the pinned public replay inputs prepared.

```sh
node --test --test-concurrency=1 publisher/ledger/*.test.mjs
node publisher/ledger/assemble.mjs ledger-translator-review.mjs
```

The integration tests compare real 1.52 guest execution against two inputs. The captured release with no directory fails the workspace reads with HTTP 503. A simulated next activation accepts a disposable appointed signer and serves anonymous reads without granting the anonymous caller a role. The identity checks use a disposable issuer and validate the separate consent route. The OAuth integration test checks single-use redemption, rotation, two storage reopens, old-token denial and the loss of maintainer access when the reviewer changes. It uses simulated browser approval with a disposable signer. These tests leave production unchanged. Uploading this candidate alone would leave the 1.52 outage in place.

## Recovering service before the next kernel

The [installation model](models/ledger-installation.json) declares two explicit authority sources for the same HTTPS origin. The installed entry point is `publisher/ledger/installation.mjs`. The installation packages the previously released translator and the unsigned candidate, and supplies no live appointment, approval, session, or state. Prism checks the digest inventory via its UORC emission. That receipt does not authorize execution or prove the deployment is running.

- **Issuer phase.** The existing 1.52 translator reads a verified, leased publisher directory. The runtime accepts only the projection signed by the pinned organization and matching its current independently selected head. The two reads must come from Prism’s trusted publisher state. Withdrawn, changed, missing and expired evidence make the directory unavailable. Never derive the head from the applicant or their envelope. A browser login cannot supply the publisher signature.
- **Activation phase.** A separate approved release can carry explicitly public scoped reviewer rows. The preparer checks the original source against the signed activation and derives just the selected rows from current approved membership. It cannot approve appointments, change roles, remove reviewers, publish or sign. The installed runtime selects the generated translator and will not fall back to the issuer if this release lacks the approved rows.
- **Continuity.** Open the same verified storage layout in either phase. Only an explicit first-use call can commission new partitions in a fresh private directory. Preserve the original pin separately from the writable layout. Never commission on startup, after a failed open, or to replace a lost store. The packaged adapter uses Node 22.23.2 with built-in SQLite and durable local files on the runtime. A standalone edge script cannot supply those file operations. The package has no public listener.

The [cutover test](publisher/ledger/cutover.test.mjs) uses a disposable publisher in an isolated copy. It enrolls a separate disposable human, verifies the original 1.52 guest accepts the appointment, and prepares the application graph change without any staged artifacts. The unmodified production trust pin rejects this simulated approval. The [installation test](publisher/ledger/package.test.mjs) regenerates all digests and independently reconstructs the UORC frames before accepting the receipt. Production verification still requires the real authorized publisher, private effect, authenticated MCP client and live SCM preparation.

## Private device participants

Prism's record contract is independent of the earlier file adapter. The [placement model](models/ledger-placement.json) selects one authorized writer for each digest using the same partition rule and ordered layout pin. Different records can belong to different participating devices. Only the approved layout determines that placement. Selecting the nearest responsive device on a retry would allow a second redemption if the first writer committed and its acknowledgment was lost.

The [browser entry point](publisher/ledger/device-runtime.mjs) separates initial storage creation from reopening a device. It requires an independent permission check, current placement, writer authority for that store and persistent browser storage. It exposes no public route for selecting writers. A store identifier is a routing label. Possessing one grants no authority.

The [private channel](publisher/ledger/device-channel.mjs) transmits the session digest, validated operation fields and an acknowledgment over an already authorized capability. The runtime accepts a local MessagePort or a [reliable ordered peer channel](publisher/ledger/device-link.mjs). The writer executes the measured 1.52 OAuth guest against a strict IndexedDB transaction. Only the selected writer holds the session record. Expiry and access decisions use the same model as the file adapter. The client receives a decision only after transaction completion. Disconnection, a missing store, stale authorization or an ambiguous timeout cannot trigger a retry against a second writer.

Use sealed personal namespace commits and private drafts for owner-scoped configuration where appropriate. They do not by themselves establish exclusive grant writers. Ordinary device enrollment also cannot confer publisher authority. The public package contains the policy, hashes and implementation. It includes no runtime placement, grant records, account secrets or deployments. Browser origin isolation does not protect against other code trusted on that origin. The browser can lose data through explicit clearing or device loss.

### Verification scope

The publisher workflow reproduces the participant inventory, exercises the placement policy and verifies the UORC receipt. The following additional tests use disposable Chromium state. Run from the dispatch model directory with the pinned test inputs and project Playwright browser installed.

```sh
node publisher/ledger/device-browser.mjs
node publisher/ledger/device-peer.mjs
```

The second test uses a private Linux network namespace with no uplink and two isolated contexts on one machine. It exchanges signaling in memory for the test only. Browser tests use synthetic permissions and exercise the underlying store, the measured kernel, the client binding and channel transport. They do not demonstrate a live publisher authorization, browser persistence permission prompt, distinct physical devices, replication, safe writer migration or a production rendezvous path. An active authoritative participant must be reachable at decision time. The live MCP endpoint still needs a trusted binding, including current publisher approval and a way to reach that participant.

## Restoring account access on the released 1.52.0 translator

The released translator reads the private `PRISM_DIRECTORY` binding independently of grant storage. A publisher can install its approved founding appointment there. Preserve existing appointments during any update. Keep the directory out of public releases and source control. A release signature by itself grants no membership.

The [account and SCM regression test](publisher/ledger/restore.test.mjs) runs the pinned translator with a disposable appointment and a simulated enrollment log. Run `node --test publisher/ledger/restore.test.mjs` from this directory. It checks anonymous workspace access, signed maintainer recognition in GraphQL and MCP, proposal listing and preparation, and continued refusal of OAuth redemption without durable storage. It submits no proposal. After deployment, check the live workspace revision, then verify the enrolled identity and role in Account and open SCM in the same browser.

## 1.52.1 account recovery review

An active device key and verified access are separate. On 1.52.0 a failed identity lookup could suppress another lookup in the same tab. The original Sign In action could create a new key even when a selected key already existed. The [two-tab test](publisher/ledger/account-tabs.test.mjs) reproduces this using four disposable keys, the pinned interface and an isolated publisher. It never opens a real account. The result demonstrates a failure mode. It cannot establish the history of a specific browser.

The [candidate inputs](publisher/ledger/account-inputs.mjs) keep the selected key across retries. An unavailable selection requires a choice. A failed verification removes stale access labels. Explicit lock persists across reload and invalidates a pending response. The [consent test](publisher/ledger/consent-browser.test.mjs) checks the selected key and requires a deliberate choice when it is unavailable. A changed selection or lock stops approval.

The [account operation](models/ledger-account-delta.json) describes the change to the console. The [emission test](publisher/ledger/account-emission.test.mjs) evaluates it against the released parent, independently checks ordered frames for the manager and translator, then verifies the inventory receipt. The [device OAuth test](publisher/ledger/device-oauth.test.mjs) exercises the HTTP and MCP path over a private channel to a disposable transactional writer. Losing the writer denies requests. Removing an appointment removes the role, while full grant revocation remains a separate operation. The harness supplies the writer connection. The current production translator has no such live connection.

A release requires the verified kernel bundle and its own conformance evidence. The account inventory and compiler preview do not activate that bundle. Keep the current appointment in place during this patch. Installing a new kernel also leaves the external translator unchanged until the operator updates it.

### Reproduce the unsigned candidate

The publisher workflow pins five public 1.52.0 inputs, the activation log and the current translator. It uses the exact catalog recording already in the project bundle. The [rebuild](publisher/ledger/account-rebuild.mjs) checks the published kernel and each application digest, updates the affected compiler projections and reopens the new distribution for a byte-for-byte self-build. The two original evidence objects are excluded from reproduction. Only pending placeholders belong in the unsigned review image.

For local review use the dispatch model directory, its pinned dependencies, a disposable Chromium installation and the five measured public inputs in `PRISM_PUBLIC_APP_DIR`. The publisher workflow specifies the file names and digests. After preparing the release fixtures, use a fresh output directory.

```sh
out=$(mktemp -d)
export PRISM_ACCOUNT_BUNDLE="$out/bundle.json"
export PRISM_ACCOUNT_BUNDLE_SHA256="129a57fc65aedf5d3a1180cc8ce11d34a6267feaa4cc1ffeb85b8e65bbe6cc35"
node --expose-gc publisher/ledger/account-rebuild.mjs "$PRISM_PUBLIC_APP_DIR" "$PRISM_ACCOUNT_BUNDLE" "$out/receipt.json"
node publisher/ledger/account-review.mjs "$PRISM_ACCOUNT_BUNDLE" "$out/receipt.json"
node --test --test-concurrency=1 publisher/ledger/*.test.mjs
```

The review command rebuilds the outer component, matches the receipt and compares the two admission engines. Read its standards verdict separately. Passing the reproducibility checks does not satisfy the standards gate. Without the bundle variables the browser tests exercise an isolated preview of the account and consent functions.

### Independent verification and handoff

Run the full check in the same shell after reproducing the unsigned candidate. Use the validator versions and binary digests in the standards catalog and verifier policy. The offline package cache must contain the pinned dependencies. The script creates a fresh directory and runs the browser, staging, independent recompile, two execution engines and protocol checks in sequence.

```sh
bash publisher/ledger/account-verify.sh --full "$PRISM_ACCOUNT_BUNDLE" "$out/receipt.json" "$out/observed"
```

The browser check creates a disposable account, reloads, saves a private profile and verifies a passkey. The tab tests also check that a delayed response cannot unlock the account. Neither run uses an operator profile. The lightweight `--browser` mode exercises the four input fixtures only.

The verifier reproduces the release from its predecessor and executes the published standards catalog. The protocol observer evaluates the capability definitions against the compiled service on both engines. Only the pending evidence bodies may change. The attached result must pass the independent verifier and both admission engines. The result is in `$out/observed/build/independent-review`. Its review request contains no reviewer signature.

The [participant package](publisher/ledger/participant-package.mjs) is separate from kernel activation. Its entry exports `createParticipantHost`. Only an installed publisher can attach an authorized private device layout and channels. The integration test imports the packaged entry again after restart and checks that removing an appointment strips its privileges. Disconnecting the private writer fails closed. An isolated test supplies its own approved placement and disposable storage. It establishes no production appointment or connection.

The full verifier also creates `unsigned-scm-handoff.json`. The parent compiler emits the unsent staging statements. The generator compares each part to the independent partitioner, checks the size limit and verifies the exact requested version. The file contains neither staged record IDs nor approval signatures. Use the printed handoff SHA-256 for readback.

```sh
node publisher/ledger/account-readback.mjs "$out/observed/build/unsigned-scm-handoff.json" "$HANDOFF_SHA256" --live
```

This optional read sends public commitments to the publisher's read-only compiler. Both the payload and the exact bytes for signing must agree. The compiler uses `version`, `bytes`, `blobTagSha256` and the model digests. A client that drops those inputs can return a prepared head for the current version. Reject a mismatched head. A match establishes preparation only. An authorized staging action must still obtain and verify the receipts before the proposal can be submitted.

### One-time 1.52.1 bootstrap

The 1.52.0 staging rule requires the running version in the standards document. The 1.52.1 witness identifies the candidate. Keep that witness intact. This maintainer-approved exception publishes a signed release outside SCM. It preserves the prior SCM revision and creates no proposal, review signature or promotion record.

To reproduce the parent after the cutover, run `node publisher/cloudflare/prepare.mjs --fixtures` and then `node publisher/ledger/account-parent.mjs "$PRISM_PUBLIC_APP_DIR"` with a fresh output directory. Both commands use immutable public ledger records.

From the full verifier's output, compare the modeled release policy and reproduce the staging decision locally. The import test exercises the unsigned handoff with disposable identities.

```sh
build="$out/observed/build"
node publisher/ledger/account-policy.mjs "$build" "$PRISM_PUBLIC_APP_DIR"
node publisher/ledger/account-import.test.mjs "$build/unsigned-scm-handoff.json"
node publisher/ledger/account-staging.mjs "$build"
```

Use a fresh output path for the translator and package. These commands are pinned to one independently checked distribution. A changed subject requires a new review. The browser rehearsal uses an isolated ledger and a disposable signer.

```sh
node publisher/ledger/account-bootstrap-package.mjs "$build"
node publisher/ledger/account-bootstrap-host.mjs "$build/independent-review/final-bundle.json" "$build/prism-translator-1.52.1.mjs"
node publisher/ledger/account-bootstrap-test.mjs "$build"
```

Before activation, check the public parent and compare the detached head with the public compiler. Neither command publishes data.

```sh
node publisher/ledger/account-live.mjs 1.52.0
node publisher/ledger/account-bootstrap-readback.mjs "$build/edge-kernel-rekor-statement.json"
```

The maintainer installs the reviewed translator, preserves settings and opens the first-party route `/?bootstrap=1&release=1.52.1` with their selected authorized key. The first approval publishes 233 statements. The second activates the head after readback. The route requires the exact signed parent and closes after the head changes.

After activation run `node publisher/ledger/account-live.mjs 1.52.1 "$build/independent-review/final-bundle.json"`. Check account continuity and authenticated MCP access separately. Public readback cannot establish a private grant.

### Activated release and private grant verification

The [signed activation](https://rekor.sigstore.dev/api/v1/log/entries/3f28651b144fe93c1deae84290c69eb5a736e6c4b10803545f04e3cb0c5c02abd3878266ca50bd52) at log index 4580364348 identifies the 1.52.1 kernel `ed0aab03b8901612bc5f8ecda8d452bba1b6049e9d1e4ea01c01192736b3a357`. The published homepage and all 36 static assets matched the build. The public workspace reported stable 1.52.1 with the prior SCM revision. The one-time signing page closed after activation.

After rebuilding the unsigned image above, run the following from the dispatch model directory with the prepared parent fixtures and Chromium installed.

```sh
bash publisher/ledger/active/verify.sh "$PRISM_ACCOUNT_BUNDLE" "$out/replay-1521"
```

The replay reconstructs the reviewed distribution from the unsigned build and two public evidence records. It checks the exact distribution, bootstrap package and translator digests before rehearsing publication on a disposable ledger. The output under `participant/` is a separate private verification build. It uses the released session machine with a proposed device connection. No private grant, device placement, account appointment or publication authority is included.

The publisher must authorize the writer, maintain its placement and deliver the appropriate private channel across separate incoming requests. Losing the writer must leave the grant unavailable. A browser test with durable IndexedDB and a local channel cannot establish production connectivity. To accept a live cutover, verify consent with a real enrolled account, an authenticated MCP read, refresh across connections, and withdrawal of access. Treat removal of maintainer privileges and termination of the grant as separate operations.

### Agent enrollment in 1.52.1

The released console has two enrollment paths. For an assistant with its own signing key, use **Onboarding → Step 4 → Register Existing Key** with the public key. The account owner signs the registration. The private key stays with the agent. A contributor's default scope is the owner's personal namespace. Read `who_am_i` and check the owner and resource scope before choosing `get_workspace({namespace: owner})`. Enrollment alone confers no access to the Foundation workspace.

In the [browser rehearsal](publisher/ledger/active/assistant.test.mjs) an isolated account registers and revokes a temporary assistant, then registers an independent signing client. The second client saves a private model with a separate draft key and reads it again through a fresh translator. The unmodified 1.52.1 service denies access to the Foundation workspace for this user. Using the temporary assistant control on the real site makes two signed account updates. The test uses only disposable accounts and a simulated ledger.

The hosted endpoint remains `https://prism.uor.foundation/mcp`. A participating browser operates through its private capability. It does not need a public listener. The installed translator still needs a way to reach the authorized writer across invocations before an OAuth client can rely on this path.

### What changed after 1.51

The [1.51 kernel](../../work/uor_admission_v2.v1510.rs#L13550-L13579) checked client metadata, the PKCE proof and the account signature before returning tokens. The 1.52.0 and 1.52.1 translators also require an acknowledged private ledger transaction on exchange and refresh. Membership can validate successfully while that transaction remains unavailable. Changing a publisher appointment cannot restore the missing storage operation.

The [continuity module](publisher/ledger/active/continuity.mjs) connects the unchanged 1.52.1 translator to the private UOR record selected by the placement model. It starts one transaction on the first record read and returns the result only after the durable commit. A changed placement, missing store or withdrawal of writer authority closes access. Reopening the participant requires a current authorization.

The [rehearsal](publisher/ledger/active/continuity.test.mjs) runs in an isolated browser using a disposable appointment. Its synthetic request delivery tests the transaction boundary. It does not prove that separate requests from a remote OAuth client can reach the selected writer. The browser's local storage alone does not provide that connection.

### Private device transport

The [peer model](models/ledger-peer.json) binds an approved client and writer to one placement, publisher, endpoint and lifetime. The [participant](publisher/ledger/active/peer-package.mjs) checks both negotiated certificate fingerprints against the current publisher approval. The signaling exchange cannot appoint a writer. Withdrawal closes access and requires fresh admission.

The release check reconstructs the participant and verifies its pinned manifest and admission tests. To also run the [two-profile test](publisher/ledger/active/remote.test.mjs), set `PRISM_PRIVATE_RTC_REPLAY=1` when invoking `publisher/ledger/active/verify.sh` on Linux with Chromium, iproute2 and unprivileged user and network namespaces. The test requires a private network with no uplink. It uses disposable approvals and in-memory signaling. Only the writer profile persists the grant. The test exercises consent, exchange, authenticated MCP reads, restart, replay rejection and withdrawal.

The test runs the participant version of the translator in Chromium. It leaves the signed translator unchanged. The hosted ingress still needs a way to deliver transactions to the selected participant.

### Signed personal workspace reader

The [reader model](models/agent-client.json) limits the client to MCP initialization, identity and personal workspace reads at `https://prism.uor.foundation/mcp`. The [packager](publisher/ledger/active/agent-package.mjs) checks these tools against the signed 1.52.1 manifest and embeds the policy into one ES module. The release workflow supplies `prism-agent-reader.mjs` and its SHA-256 checksum.

This module is for an agent that already holds its own registered WebCrypto Ed25519 key pair. The owner registers the public key in Prism Onboarding. The agent keeps its nonextractable signing key in its own custody. The code below runs inside that agent, with its existing key handles and the expected owner URI.

```js
import {connectAgent} from './prism-agent-reader.mjs'

const reader = await connectAgent({privateKey, publicKey, owner})
try {
  const workspace = await reader.getWorkspace()
  // Use the verified personal workspace in the agent.
} finally {
  reader.close()
}
```

The reader checks the delegated identity on every workspace read. A scope mismatch or revocation closes the reader. The module does not enroll accounts, confer organization access, write drafts or implement the ChatGPT OAuth exchange.
