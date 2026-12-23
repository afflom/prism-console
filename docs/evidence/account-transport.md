# Delegated account queries

The [account display composition](account-views.md) is the parent of this
step. The [query model](../../build/dispatch-model/models/account-transport.json)
specifies the same-origin destination, request policy, authorization
scheme, RPC version, method, tool, response fields and validation steps.
The [reader](../../build/dispatch-model/src/account-transport.js) constructs
a fresh request for each call. Caller credentials and query variables
remain transient. The endpoint and credential policy are fixed. The existing
photo and initials controls retain their bounds.

## Replay from build/dispatch-model

Start with build/combined-account-views.json and the prior review inputs.

```sh
node --max-old-space-size=2700 bootstrap/measured-operands.mjs --account-transport
node tests/account-control.mjs --account-transport
node tests/account-transport.mjs
node tests/account-transport.mjs --portable
CHROMIUM=/usr/bin/chromium node tests/queue-controls-review.mjs
CHROMIUM=/usr/bin/chromium node tests/browsing-views.mjs
node tests/composed-review.mjs --account-transport
```

The source, compiled projection and emitted callback are checked separately.
The negative tests substitute another endpoint, enable ambient credentials,
follow redirects, change the tool, accept 403 or skip the envelope check.
The comparisons use local responses and test credentials. They provide
no real provider result or authorization to change grants.

The parent 5a7c0e23 produced d9ba3c6f (8,309,987 bytes, with 78,620
bytes remaining before evidence). Both engines reproduced identical
bytes. The default requests and outcomes matched in 8,000 comparisons,
including 435 direct queries checked for the RPC body, destination and
credential policy. All 17 transport substitutions affected an observation.
The worker was byte-identical. Only the account model and delegatedQuery
changed in the manager. The composed review verified 220 browser and 70
worker sites, and refused all relocations. The changed callback remains
in the application inventory pending independent review.

Both engines and the independent verifier refused all six altered models.
The later [source adapter review](browser-probes.md) checks 19 additional
sites on this distribution. The delegated query itself remains open.
