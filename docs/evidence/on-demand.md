# On-demand isolated workspace

Start from a reviewed package. No running Testnet or permanent deployment
is needed. The bootstrap creates the private slot and ledger. Once it is
running, #17 provisions named instances from private revisions inside it.
Stable remains unchanged.

## Reproduce the disposable run

From build/dispatch-model, first build the [reviewed fallback image](reviewed-origin.md).
Use a fresh directory for the package.

```sh
node bootstrap/package-slot.mjs build/replay-fallback/package --model-grants \
  tests/peer-origin.json ed00076989cfd21b0984fd548962efbc6997f37fc5d27f404c0be99f09ef0dc8 \
  build/replay-fallback/visible.json a33a0f8cfe04a848704cd51427541db6d14675ffda0afcc89d10e1e60d6d6385 \
  0b713bcc661d7599b03fd53a74af99daf556eba4725e86ed3ae95754cf88640c
node tests/on-demand-cli.mjs
```

The [CLI test](../../build/dispatch-model/tests/on-demand-cli.mjs)
uses an isolated resolver and a fresh private directory. It starts the
worker, checks discovery and ledger identity, rejects a foreign host and
network-path request, and enrolls a disposable account over the private
socket. Concurrent start, resume, recovery and retirement all fail while
the worker owns the lease. After graceful stop and resume the authenticated
account still has the same key and member role. The test then interrupts
the worker, restores the archive, resumes the same workspace and checks
the account again. Retirement refuses further startup. Recovery boots
the archived translator against the disconnected parent resolver and
checks the original 29 tools. No publisher receipt is issued.

## Operator commands

Use Node 24 and an operator-owned parent directory. Set WORKSPACE to a
new child path. ADAPTER is a trusted private JavaScript module. For the
disconnected rehearsal only, use `tests/on-demand-operator.mjs`. Run
start and resume in the foreground. Use another terminal to stop the
process, or send SIGTERM. A stop preserves the private ledger.

```sh
node publisher/testnet.mjs start "$WORKSPACE" "$ADAPTER"
node publisher/testnet.mjs stop "$WORKSPACE"
node publisher/testnet.mjs resume "$WORKSPACE" "$ADAPTER"
node publisher/testnet.mjs stop "$WORKSPACE"
node publisher/testnet.mjs retire "$WORKSPACE" "$ADAPTER"
```

After an interruption run
`node publisher/testnet.mjs recover "$WORKSPACE" "$ADAPTER"` before resume.
Retire only after the final session. The retirement marker prevents
reactivation and keeps the ledger and recovery archive available under
the operator's retention policy. The foreground service uses two Unix
sockets inside the mode 0700 workspace. Forward the isolated HTTPS route
only to testnet.sock with its original Host header. Never forward stop.sock.
The adapter and workspace must be inaccessible to requesters.

## Publisher creation boundary

The adapter default export supplies the following trusted host operations.

| Input or operation | Responsibility |
| --- | --- |
| packageDirectory, review | Immutable package and independent origin, imageSha256, requestSha256 and packageManifestSha256 |
| bindings(pins) | Return the private directory, identityPeer and applicable authorization or nonextractable issuer keys. The workspace sets the database path. |
| activate(pins, root) | Provision the isolated signed resolver selection for this image and its ordered parts. Preserve the previous selection. Never change stable. |
| resolveActive(origin) | Authenticate the live [gateway selection](reviewed-origin.md#operator-gateway) independently on startup and each request. |
| mount(pins, route) | Attach the isolated route only after the packaged entry has passed its startup checks. The host can use route.fetch or the private socket. |
| withdraw(pins) | Remove only this slot's route. Support repeated calls and a partial activation. |
| restore(pins, bytes) | Restore and verify the prior isolated resolver state with the pinned 1.51.0 recovery bytes, including on a fresh process after interruption. |

The module receives the generated slot and ledger identifiers through
pins. Keep them and raw operator records private. The trusted in-process
interface is createWorkspace followed by startWorkspace, which returns
the active route, gateway control and stop function. Use the private
control with #46's verified steward transition. No approval or recovery
receipt can be inferred from a successful process start.

The connected 1.51.0 draft and graph operations cannot register a signed
resolver selection or bind the publisher's private directory and route.
A publisher run requires those operator capabilities at activation time.
The included test adapter cannot supply publisher authority.

## Member restart on the new workspace

Build the [reviewed bound image](reviewed-origin.md). Set ENROLLMENT and
FOUNDING to absolute build/dispatch-model directories from #10 ef143cda
and #46 0054c142. Run from #35 with CHROMIUM set to the browser executable.

```sh
node tests/on-demand-member.mjs "$ENROLLMENT" "$FOUNDING"
```

This test generated fresh keys for dd10b701, started a new workspace,
checked 63 enrollment responses across three restarts and retained the
click profile. The same process privately captured the validated member
public key. The stale steward sequence failed before restart. Applying
the disposable detached approval to the current gateway changed MCP
authority from member to maintainer, while GraphQL retained member and
both reads agreed on the key. The transition checked 12 responses with
zero off ledger. The workspace was then stopped and retired. Counts can
vary with browser timing. The installation receipt and approval were test
inputs only and were never written as publisher evidence.

## Materialized Testnet operator

From build/dispatch-model after the [reviewed fallback build](reviewed-origin.md),
run the following with a new output directory.

```sh
node bootstrap/package-slot.mjs build/demand-local-1 --model-materialized tests/peer-origin.json ed00076989cfd21b0984fd548962efbc6997f37fc5d27f404c0be99f09ef0dc8 build/replay-fallback/visible.json a33a0f8cfe04a848704cd51427541db6d14675ffda0afcc89d10e1e60d6d6385 0b713bcc661d7599b03fd53a74af99daf556eba4725e86ed3ae95754cf88640c
node tests/on-demand-cli.mjs --materialized
```

The CLI test generates a private disposable operator configuration and
checks package 9c131e66. It exercises the ordinary command below. It
also substitutes the archived parent and corrupts the selection record
separately during service. Each request returns 503. An invalid signature
on resume leaves the exact archived bytes active.

```sh
export PRISM_OPERATOR_CONFIG=/private/operator.mjs
node publisher/testnet.mjs start "$WORKSPACE" publisher/adapter.mjs
```

Use the same adapter for resume, recover and retire. Stop takes the
workspace alone. The private module exports a default object with
packageDirectory, review (origin, imageSha256, requestSha256 and
packageManifestSha256) and authorizationKey (trusted Ed25519 public JWK).
Its authorize(bytes) obtains the unpadded base64url signature over the
canonical isolated activation statement on every start or resume. It
binds the package, slot, ledger and recovery image and excludes stable
changes. The publisher keeps its signing operation outside this tree.
bindings(pins) supplies the initial private directory and the matching
OpenID keys for an issuer build. Optional attach(pins, socketPath) and
detach(pins) connect and withdraw a separately managed private ingress.
Without them the listener stays on the private Unix socket.

The gateway checks the signed file and the active image digest on every
request. The package loads the reviewed kernel and assets locally without
replacing fetch or claiming a DNS or transparency-log observation.
Recovery disables the selection and compares the restored bytes with the
pinned parent. The workspace stores the approved directory and next
sequence together under its exclusive lease. The seed or the latest
snapshot is required on resume. A missing state file fails closed.

With #46 33053ff the bound member run above now uses this adapter and
stops and resumes again after approval. The same profile retained the
same account and maintainer authority across six further ledger checks,
sequence two was required and retirement prevented another start. All
signatures in these tests are disposable. Live publisher review remains open.

## Authenticated installation handoff

Supply the reviewed origin model as modelBytes (a Buffer) in the private
configuration. The external authorize(bytes) also reviews and signs the
installation statement. This separate statement covers the exact receipt
digest and all active pins, with stable changes excluded.

After an interrupted activation, recover reads the still-enabled signed
selection under the exclusive lease. It withdraws and restores the slot,
then reads the restored parent bytes and checks their SHA-256. On resume
the adapter reads the signed selection again after the package probe.
The canonical report binds both selections and the measured parent.
Its digest enters the installation receipt. A fresh workspace without an
interruption has no recovery observation to export.

```sh
node publisher/testnet.mjs recover "$WORKSPACE" publisher/adapter.mjs
node publisher/testnet.mjs resume "$WORKSPACE" publisher/adapter.mjs
# In a second private shell with the same PRISM_OPERATOR_CONFIG
node publisher/export-installation.mjs "$WORKSPACE" "$NEW_PRIVATE_OUTPUT"
```

The export verifies the detached signature against the configured public
key, runs verifyModeledInstallation and bindSlotPackage, and confirms the
slot is still active. It emits verified.json for #10 and #17, receipt.json
for #46, recovery.json, the two digest files and the signed handoff. Keep
the output private. A normal stop cannot establish interruption evidence.

For a disposable run, give tests/on-demand-member.mjs the #17
build/dispatch-model directory as its third argument after #10 and #46.
A child process dies after selection readback and before mounting. The
parent verifies recovery against the archived bytes, resumes and checks
the actual export. Changing the recovery slot or signature fails. Each
restart refuses export while stopped and verifies the same installation
after resume. The test uses generated isolated keys only.

## Detached membership control

Use [the #46 operator command](https://github.com/afflom/prism-console/blob/4e65b72/docs/evidence/steward-command.md)
with the recovered workspace. The optional stewardControl hook receives
the active gateway and a reader that rechecks the signed installation
against the selected bytes on each request. Its private socket is closed
before the gateway. The integration test prepares the same canonical
bytes independently, refuses a different slot and bad signature, applies
the detached test approval, rejects replay both immediately and after
stop/resume, and rereads the same profile.

### Recovery without a source checkout

Run `node tests/package-only.mjs` after preparing `build/demand-local-1`.
The deployment copy has no `work/`. It starts the materialized adapter,
enrolls an account, stops, refuses invalid authorization, resumes, survives
SIGKILL through explicit recovery, resumes again and exports the signed
installation. The same account is readable after both restarts. The test
also appends a byte to a separate copy of the recovery archive and requires
the verifier to refuse it. The deployment verifies the packaged archive
against the independent 4149d5e0 digest before parsing it. Initial packaging
still reconstructs that archive from the original chunks.

### Named instances on the recovered workspace

From dispatch-model, give the absolute dispatch-model directories of #17
and #27 and a new output directory.

```sh
CHROMIUM=/usr/bin/chromium node tests/publisher-lifecycle.mjs --on-demand "$LIFECYCLE" "$JOURNEYS" build/lifecycle-auth-a
```

The [history](issuer-demand-lifecycle.json) uses a disposable issuer and
operator key. The run interrupted activation, recovered and checked the
signed export on both mounts. It reopened the fixture directory, checked
202 ledger headers and 14 writes, paired seven browser and MCP observations,
and refused restart after retirement. Both sessions refused nine invalid
requests. The independent retained enrollment case is tracked on #17.
