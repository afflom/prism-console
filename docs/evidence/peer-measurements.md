# Enrolled browser measurements before and after peer revocation

[Run record](peer-measurements.json) for the combined issuer and browser
checks build from #8 at efd343a. Supply those bytes to this branch.
From `build/dispatch-model` with Chromium installed, run

```sh
node --max-old-space-size=2420 tests/cross-os-identity.mjs --measurements \
  --bundle build/issuer-browser-checks.json --evidence build/peer-run.json
jq '{bundleSha256,kernelSha256,scope,browserEngine,node,probes,review}' build/peer-run.json
```

Chromium loads the supplied workspace through an intercepted origin.
The ledger is in memory. Each of the three authorities runs in its own
loopback process. The browser enrolls a disposable account, publishes
a private profile, clears local preferences and reloads. It uses the
onboarding assistant test to exercise a delegated read, a forbidden
namespace and revocation before running the built-in suite twice.

The first run passed 31 of 37 journeys including all 26 probes. Revoking
the peer grant in the same page withdrew J-14 and its dependent J-13
diagnostic. Account, profile and assistant readbacks still passed.
The verifier checks the exact inventory and replays raw measurements
before discarding the private values. In each run it rejected six changes
covering the peer response, diagnostic, privacy, revocation, duplicate
row and overall verdict. The separate identity matrix exercises both
kernel engines and Chromium. Browser measurements use the native engine.

The suite correctly withheld an overall pass. J-24 lacked a confirmed
release preview and approval. The session did not perform the private
draft, personal publication, app launch, release handoff or real provider
journeys. The J-26 through J-28 probes and the execution journeys with
the same numeric prefixes have different IDs. This run does not establish
publisher acceptance, durable storage or a live provider login.
