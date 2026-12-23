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
