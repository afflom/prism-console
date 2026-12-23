# Browser checks with independent issuer and namespace keys

Start with the [corrected ownership ledger](ownership-installation.md).
Use a fresh output directory and set JOURNEYS to the absolute
build/dispatch-model directory from #27 at 922c8ab.

```sh
CHROMIUM=/usr/bin/chromium node tests/slot-peer.mjs build/issuer-replay --browser --capture "$JOURNEYS" --onboarding --profile-fix --media --shell --assistants --issuer
```

The runner uses the bridge.test origin model and generates two nonextractable
issuer keys in memory. Only the public keys go into the request. The
[visibility fix](https://github.com/afflom/prism-console/pull/27) is applied
before packaging. Changing the issuer keys changes the request and manifest.
The image remains
`9657c7658720a644db2f1d6f363b07c497b053e94a60f5ea814f88e307648ad6`.
The combined run checks both key routes after startup and reopening. It
rejects three alternate issuer paths and an origin model missing the path.

The [paired run](issuer-journeys.json) includes the additional consent
check. It recorded 24 of 37 journeys across 48 separate Chromium contexts.
The [peer report](issuer-projections.json) records eleven worker opens and
nine ledger writes on that same package. J-25 checked the namespace document
and ETag, 42 rule ranks, all 52 planted defects, the graph source and a
missing proposal through a causal read. Removing any observed receipt
dropped its corresponding journey. Thirteen remain incomplete.

All observations use a loopback bridge, disposable identities and isolated
storage. They do not establish a publisher installation or release readiness.

After checking the manifest again the runner reopens the same SQLite database
and exercises both RS256 and EdDSA consent flows. Each verified a signed
identity and readback after another reopen. Incorrect PKCE verifier, code
reuse and use of the ID token as an access token all failed. These are local
issuer observations. They do not count toward live provider coverage.

## Studio, queue, personal applications and sharing

Use #27 at a210f04 with the same ownership input and a fresh directory.

```sh
CHROMIUM=/usr/bin/chromium node tests/slot-peer.mjs build/issuer-expanded --browser --capture "$JOURNEYS" --onboarding --profile-fix --media --shell --assistants --issuer --studio --queue --personal --grants
```

The [review](issuer-expanded.json) verified 29 of 37 on one package.
The [projection checks](issuer-expanded-projections.json) recorded 21
ledger writes across 18 opens. The grants option includes the exact installed
translator in the public proof responses. Personal publication and app
launch use independent sessions. The queue inspects the two proposals
without approving either. Both issuer consent checks passed again after
reopening. Eight journeys remain unverified by this run.

## Separate discovery with the issuer binding

For the corrected image use the ownership ledger above, #27 at e257ef6
and a new directory. The earlier issuer images fail rank 27 because they
also advertise OpenID in the fallback OAuth document.

```sh
CHROMIUM=/usr/bin/chromium node tests/slot-peer.mjs build/issuer-bound --browser --capture "$JOURNEYS" --profile-fix --media --shell --issuer --bound-issuer
```

Without PRISM_OPENID the installed worker served both fallback documents
exactly as admitted, with the four MCP scopes. Identity authorization
returned 503. With the binding, the worker serves the runtime issuer
discovery instead. Only authorization_code and openid are offered there.
RS256 and EdDSA consent and readback passed on the visible package. Both
clients received invalid_scope for openid email, profile and uor:admin,
and unsupported_grant_type for refresh_token and client_credentials.
Neither invalid exchange consumed the valid code.

Run #30 e3400600 tests/release-handoff-receipt.mjs with --bundle pointing
to each generated file. Both engines reached the staging receipt check
and rejected the three wrong receipts without writing. Missing head
failed during preparation. Each complete disposable control wrote once.

| File | Image prefix | Native and portable evidence |
| --- | --- | --- |
| bundle.json | 11ae0eef | [before visibility](issuer-fallback-receipts.json) |
| visible.json | 2b032237 | [after visibility](issuer-visible-receipts.json) |

These are isolated controls. No publisher keys or hosted release were used.
The separate --signing-machine experiment uses the 5fc40cc7 ledger and
its existing visibility code. It retains the historical discovery layout
for comparison and cannot be combined with --bound-issuer.

## Combined browser run on 2b032237

Using #27 at 930a026 with the ownership ledger and the corrected discovery
path, run from the #35 model directory. Keep the generated directory
private and use a new directory for each attempt.

```sh
CHROMIUM=/usr/bin/chromium node tests/slot-peer.mjs build/bound-journeys --browser --capture "$JOURNEYS" --onboarding --profile-fix --media --shell --assistants --issuer --studio --queue --personal --grants --diagnostics --persistence --bound-issuer
```

The [review](issuer-bound.json) and [projection record](issuer-bound-projections.json)
agree on the manifest. One package recorded 31 of 37 journeys with
25 ledger writes and 19 worker opens. Both holder sessions passed 14
baseline diagnostics and 40 contrast checks. The incomplete suite refused
reconciliation. Removing each observed receipt dropped the corresponding
journey. Both consent algorithms passed after reopening the database.

The six missing journeys cover preview after promotion, multi-account
provider access, durable draft handoff, web-agent release handoff, live
Google and a live assistant. This isolated run grants no hosted credit.

## Named Testnets on the bound issuer package

The [local lifecycle run](issuer-lifecycle.json) used 2b032237 and an
independent disposable issuer package. From build/dispatch-model, set
LIFECYCLE and JOURNEYS to the absolute paths of the corresponding
directories on #17 at 3790798e and #27 at cb6a679. Set CHROMIUM to the
browser executable and choose a fresh output path.

```sh
CHROMIUM="$CHROMIUM" node tests/publisher-lifecycle.mjs --bound-issuer "$LIFECYCLE" "$JOURNEYS" build/lifecycle-bound
```

The browser and MCP agreed on seven startup observations across three
distinct bundles. One instance was upgraded, rolled back and retired.
Its attempted restart failed. Its replacement started while the other
instance retained its head. Two authenticated sessions shared a checkpoint
and each refused nine invalid requests. Three slot opens produced 202
checked MCP ledger headers and 14 writes. The in-memory verifier also
rejected removal or substitution of each of the slot, request and package
manifest hashes. The test does not persist the simulated installation
receipt or claim publisher verification. The named instances and ledger
were local fixtures.

## Reviewed origin with both replay comparisons

Repeat the bound journeys command above with a fresh output directory
and replace `--bound-issuer` with `--reviewed-origin`. Keep
`--diagnostics` for the J-13 paired Testnet observations. This uses a
fresh disposable issuer with the same [reviewed image](reviewed-origin.md)
dd10b701. The new keys change the request and manifest.

The [browser review](issuer-reviewed.json) and [projection record](issuer-reviewed-projections.json)
share manifest 75d6dd52. The run observed 31 of 37 journeys, 19 opens,
782 checked headers and 25 ledger writes. Both RS256 and EdDSA consent
and signed identity readback succeeded after reopening. Reused codes,
wrong verifiers and ID tokens as bearer credentials were refused.
The same six journeys listed above remain incomplete.
