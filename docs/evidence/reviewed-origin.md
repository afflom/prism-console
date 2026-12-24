# Isolated replay origin

Use the [ownership ledger](ownership-installation.md) as input. From
`build/dispatch-model`, set JOURNEYS to the absolute path of the same
directory on #27 at cb6a679. The projection module is checked against its
SHA-256 before import. Use a fresh output directory for each build.

The model selects the resource and issuer comparisons in
`protocol.replay`, including the trailing slash vector. The build checks
the two original operands before replacing them and rebuilds the service
layout if present. It retains the unrelated negative resource vector.
The bound model keeps runtime issuer discovery separate from the OAuth
fallback document. Both examples use a reserved test domain.
The second contains public keys from an expired disposable process.
No matching private keys are needed for replay.

```sh
fallback=ed00076989cfd21b0984fd548962efbc6997f37fc5d27f404c0be99f09ef0dc8
bound=4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90
node bootstrap/reviewed-origin.mjs tests/peer-origin.json "$fallback" "$JOURNEYS" build/replay-fallback
node bootstrap/reviewed-origin.mjs tests/replay-bound-origin.json "$bound" "$JOURNEYS" build/replay-bound
node tests/reviewed-replay.mjs tests/peer-origin.json "$fallback" build/replay-fallback/visible.json \
  a33a0f8cfe04a848704cd51427541db6d14675ffda0afcc89d10e1e60d6d6385 \
  0b713bcc661d7599b03fd53a74af99daf556eba4725e86ed3ae95754cf88640c
node tests/reviewed-replay.mjs tests/replay-bound-origin.json "$bound" build/replay-bound/visible.json \
  dd10b70172628177746a221727efc2beaf82ec2873084f0966b8bade42de24f6 \
  48ee867439671cf8e9c1b7864eb270ac1eeee95c4fa0a2c97799fb82dc05226c
```

The last two arguments are the SHA-256 of the final image and canonical
unsigned request. The base bundle precedes the profile visibility fix.
Only the final image and request form a pair. Using fresh public keys
changes the bound request and package manifest.

On native and portable engines MCP and GraphQL agreed on all eleven
checks for both images. Ten passed. The existing
[declaration failure](capability-transcript.md) keeps `runtime.accepted`
false. Substituting either the stable or unrelated issuer also failed
`issuer.binding`. OAuth authorization accepted the modeled resource with
and without a trailing slash and refused both other origins with HTTP 400
`invalid_target`. The earlier 2b032237 control failed both origin checks
even with matching discovery.

These are offline checks. The Foundation operator must review the actual
origin, public keys, clients, image and request independently before
packaging. No signed resolver, installed slot or receipt is implied.

## Operator gateway

For a modeled issuer package use the [Foundation operator procedure](publisher-bridge.md#foundation-operator-procedure)
for private storage, backup, resolver configuration and recovery. Use the
actual reviewed image and its ordered parts in place of the older fixed
image. After separate review of the three input pins, package it using

```sh
node bootstrap/package-slot.mjs "$NEW_DIRECTORY" --model-grants \
  "$PUBLIC_MODEL" "$MODEL_PIN" "$IMAGE" "$IMAGE_PIN" "$REQUEST_PIN"
```

Have the operator independently authenticate the resulting manifest and
provision the ledger exactly once. Use one immutable, read-only package
directory per version. A trusted Node gateway needs
`publisher/gateway.mjs` and `verifier/slot-package.mjs` in their relative
locations outside the package. Mount it on the isolated route only.

```js
import {mountTestnet} from './publisher/gateway.mjs';
const gateway = await mountTestnet({
  packageDirectory,
  pins: {origin, imageSha256, ledgerSha256, slotSha256, requestSha256, packageManifestSha256},
  resolveActive,
  bindings: {database, directory, identityPeer, openid: {keys}}
});
export default {fetch: request => gateway.fetch(request)};
```

All variables come from private host configuration. The host supplies
`resolveActive(origin)` from its authenticated, current signed resolver
configuration. It must verify the selected image and ordered parts and
return exactly the six fields shown in `pins` from the active deployment.
Reject stale, unsigned, unavailable or revoked selections. Echoing the
expected pins would defeat this check. The adapter consumes the operator's
verified selection and cannot issue it. No request header, URL parameter
or data served by the slot may supply that configuration.

The directory is the publisher directory object. The identity peer uses
the publisher's namespace, local and peer authorities. The issuer keys are
nonextractable private key pairs matching the reviewed public model.
Drain requests and call `await gateway.close()` before retiring a worker.
Use a fresh process for replacement or rollback. Do not publish host
errors, private directory material, keys, resolver records or raw receipts.

Run `node tests/publisher-gateway.mjs build/replay-bound/visible.json`
for a disposable exercise. The same test accepts the earlier 2b032237
control. Each creates a fresh local package and opens the gateway twice.
It verifies discovery, key publication and MCP ledger identity. It changes
each selection field before startup and during service, checks a switch
during startup and exercises missing bindings, a different ledger, invalid
package pins, resolver errors, cross-origin requests and shutdown.
The isolated resolver and local observations cannot establish installation
or recovery on Foundation infrastructure.

## Retain the #10 member across a #46 decision

The private gateway process holds a mutable reference to the mounted
gateway and exposes only a fetch handler that looks up the current
reference. The initial slot snapshots the directory. A page refresh
cannot update it.

1. Have the holder read GraphQL userAccount and MCP who_am_i from the
   retained enrollment. Use #46's observeMemberSession in the holder
   process. Check that account and effective role are both member.
2. The operator verifies the detached approval from the authorized
   steward for this installation, enrolled subject, public key and
   proposed certificate. Directory construction alone grants no approval.
   Keep the verified directory private. Only the operator can call
   `gateway = await gateway.reopen(approvedDirectory)`.
3. The old gateway stops accepting work, waits for in-flight dispatches
   and closes storage before reopening. Replacement fixes the original
   database, ledger, origin, slot, image, request, package and resolver.
   The operator can change only the directory. On failure leave the
   route unavailable and investigate privately. Never expose reopen as
   an HTTP method.
4. After the replacement returns, have the holder reopen the same profile
   in a fresh session. Check that GraphQL still reports member and that
   MCP reports maintainer for the same subject and key. Keep the J-30
   record intact and return redacted session observations separately.

For a local test append the absolute path of #46's build/dispatch-model
directory at 31ae9ba6 to the publisher-gateway command above. It uses
a fresh test account with an initially empty directory, a disposable
fixture approval and two replacements. The second removes the fixture
certificate. It exercises the #46 session verifier with real kernel
responses. It does not access the retained browser profile or establish
steward approval on Foundation infrastructure.

## Check the team installation before mounting it

From build/dispatch-model on #27, review the public model and the
development distribution independently. Use the expected SHA-256
values for those inputs and for the proposed image and request.
The request file must be the exact canonical unsigned request bytes.
Keep real operator inputs outside the checkout.

```sh
node tests/reviewed-replay.mjs "$MODEL" "$MODEL_SHA" "$IMAGE" "$IMAGE_SHA" "$REQUEST_SHA" \
  --team "$SEED" "$SEED_SHA" "$REQUEST"
```

This mode checks the combined browser's isolated ledger adapter.
It reconstructs the isolated source from the reviewed distribution,
including the issuer, peer audience, client and J-23 comparison. It
also reconstructs the library and compares the emitted worker and
served identity documents before loading the worker. The supplied
request must match the one calculated from the model and distribution.
The test verifies discovery of compiler, private revision and Testnet
actions. On both engines it calls `prism_compile` via MCP with
`action=rebuild_workspace` and `view=graph`, then checks the base
source and runtime library against the distribution.

For offline refusal controls using the public fixtures, run

```sh
node tests/shared-browser-fixture.mjs --combined-browser
node tests/team-origin.mjs
```

The controls reject changes to the distribution digest, model, request,
adapter, library, source, worker and client document. The 72effce9 input
and 433f5b29 installation gave source
`blake3:94cdf40cd8556426eca48dfde5c0a2723666e9ce476e8970ce92488ccc2fdc99`.
MCP and GraphQL agreed. Both engines refused the two wrong issuers
and two foreign resources. The runtime declaration remains unaccepted.
The offline replay supplies no live route, grant or installation receipt.
Verify the actual service and cross-account isolation separately.

### Two private accounts after restart

Build [the corrected reader installation](browser-journeys.md#session-corrected-offline-installation)
through `build/publisher-session-review.json` (ce175d47), then run

```sh
node tests/team-revisions.mjs
```

The test packages that exact image for the isolated review.test gateway
with new in-memory issuer keys. These keys change the public model and
request digests for each run. The published e83c4930 request belongs to
the static fixture only. All MCP responses must come from the selected
private ledger.

Two disposable members enroll with separate signing and draft keys.
The first previews and saves two app compiler projections through MCP.
After the gateway restarts, a new SDK session must recover the same
checkpoint and both operations. The second member gets the immutable
reference and must receive `REVISION_UNAVAILABLE` for both open and build.
The owner must rebuild the checkpoint with a bundle digest and
`releaseReady=false`. The test retires the workspace and removes the
temporary package and ledger.

This tests member sessions within one process against the materialized
gateway. Remote agent enrollment, delegated maintainer authority and
publisher acceptance require separate evidence.

On 23 December the ce175d47 run passed both refusals and rebuilt
`blake3:a23d1bfc3c4f1c79f4db40e5f580f0830db717f6ee03f408487fca4c26234672`
from the recovered revision. The earlier static review.test image
a05a62a7 also matched source
`blake3:30b7c28ebc803cb26f2f5cb708ca9cf15b43715d5d43282d3925f26d4548fa5d`
through both compiler engines. All six files in its package verified.

For the [reader reset](browser-journeys.md#clear-the-previous-reader-before-sharing-an-isolated-workspace),
generate `build/publisher-reset-review.json` and run
`node tests/team-revisions.mjs --reader-reset` in a fresh shell.
The command selects 4fb5dfd8 and checks its full image digest.
A conflicting PRISM_DISPOSABLE_IMAGE_SHA256 or an unknown flag fails
before a workspace is created. The same two-member checks apply to
this build, including use of fresh issuer keys.

On 23 December the 4fb5dfd8 run recovered both edits after restart,
refused both operations by the second account and rebuilt
`blake3:4252215a02cd1aa283eff02e29e82fb792f3d461828431b3505e8985564bc393`
for the owner. The workspace retired and the temporary ledger was removed.

### Delegated compiler across processes

On the [reader reset installation](browser-journeys.md#clear-the-previous-reader-before-sharing-an-isolated-workspace)
run `node tests/team-generation.mjs` from build/dispatch-model. Use
4fb5dfd8 as the installation. This test needs no publisher credentials.

A disposable member enrolls and delegates contributor access to a new
agent. Each sign-in runs [the SDK client](../../build/dispatch-model/tests/self-generation-agent.mjs)
in a fresh process with access to its own key, the client, the edit
helper, package metadata and dependencies. It receives the MCP address,
ledger identity, draft key, expected source digest and requested change.
It cannot read the source tree or the generated distribution. Loopback
carries the requests to the isolated gateway. The owner retains its own
signing key.

1. The agent reads the installed compiler model, defines CompilerIdentity,
   changes chunk planning and saves the private checkpoint.
2. The gateway restarts. The owner reopens the checkpoint, compares
   both operations, builds the revision and starts a named Testnet.
3. A new agent process reopens that revision. It checks that the
   original compiler refuses to extract KernelIdentity from the first
   definition and to edit the newly introduced chunk policy. It asks
   the running child to build both changes together.
4. The agent upgrades the instance, checks rejection of the stale
   selection and rolls back. After another restart the owner checks
   the selected revision, stops the instance and retires it.

The 23 December run on 4fb5dfd8 started
`blake3:668cc3760d0a90f5ec7f72a16db64336c0acc100df42e41f076e1a33ac4f205c`
and generated
`blake3:dfd296ddcb0c101e955992c4cbb81a703d710a221caeeed757926562ce6519a6`
on that child. The three attempts on the parent were refused, the
upgraded kernel matched the successor and the old selection was refused.
The original child was selected again after rollback and restart.
Both executions reported `releaseReady=false`. This is an isolated
functional check. It does not supply a signed installation receipt
or admission for the public distribution.
