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
