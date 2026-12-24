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

## Translator verification

The candidate re-enters the signed guest for request-scoped reads. It keeps the original directory when one is provided. A verified activation can supply the initial reviewers when that directory is absent. Preview, stale or fallback activations cannot supply them. The grant transaction still requires a trusted, durable record effect. The generated module contains no storage instance, appointment, issuer signing material or test activation.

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
