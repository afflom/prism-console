# Enrolled review and candidate preview

The [public record](peer-approval.json) extends the [identity and personal
application run](peer-measurements.md). Supply the combined-paths image
from #8 at e67d9fc to this branch. From `build/dispatch-model` run

```sh
node --max-old-space-size=2560 tests/cross-os-identity.mjs --measurements \
  --personal --approval --bundle build/combined-paths.json --evidence build/peer-approval-run.json
jq '{bundleSha256,kernelSha256,scope,browserEngine,node,probes,review}' build/peer-approval-run.json
```

A separate Chromium context submits a change in Studio as a disposable
contributor. The enrolled holder receives a maintainer grant in the
fixture directory and approves that candidate in SCM. One delayed ledger
read causes the first promotion request to return “Approval required”.
The retry obtains the promotion statement. The browser intercepts the
deployment request and the parent stays unchanged.

The test checks both signatures and compares the submitted payloads to
the ledger writes. Each Testnet run must fetch a fresh, private preview.
The verifier compares all four J-24 steps to the signed change, approval
and worker responses. It challenges the candidate ID, preview revision,
log index, operations digest and parent in addition to the eight earlier
controls. Neither diagnostic may append a record.

This run uses an intercepted origin, an in-memory ledger and disposable
identities. It exercises no hosted provider, stable deployment or release
signing by a human maintainer.

## Result on 352aa7f3

All 26 public probes and 34 of 37 journeys passed with the peer active.
After revocation J-14 and its dependent J-13 diagnostic failed, leaving
25 probes and 32 journeys passing. Both runs rejected all 13 altered
reports. The complete inventory remains open for J-26 durable draft
handoff, J-29 browser and agent release handoff and J-32 provider linking.
