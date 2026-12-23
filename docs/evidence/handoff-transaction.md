# Keep the reviewed release intact during the handoff

The browser can wait for a graph verdict and an independent attachment
while the open release is being edited. Previously the browser compared
the subject and the bundle, then built the successor receipt from the
current receipt fields. A late readiness change could thus accompany
evidence for the earlier release.

The regression test reproduces this on the identity-observations build
`99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354`.
The corrected build is `1b67562fdfb03ce257154b2e1ae71c517302b4833ea36176a16c2531d5a600b1`.
Both engines rebuilt the same 8,320,431 bytes, leaving 68,176 before
attachment. The identity checks from the parent remain in this build.

## What changed

The [two additional steps](../../build/dispatch-model/models/handoff-transaction.json)
bring the release handoff model to 44 steps.

* `attachment` compares the live receipt with a copy taken before the
  first await and checks that the live bundle bytes are unchanged.
  The successor is built from the saved receipt.
* `commit` compares the entire pinned revision, receipt digest, release
  links and operation batch with their current values before applying
  the successor and recording the browser's admission.

The compiler checks the canonical digest of the projected steps.
The previous controller and model checks remain available for older
builds. Both the parent and child have 58 handoff callbacks and 22
nonempty application groups in the current verifier. This change grants
no independent review credit.

## Reproduce

Start with the [identity build](authority-sites.md#identity-observations)
in `build/dispatch-model` with Chromium available through `CHROMIUM`.

```sh
node --max-old-space-size=2450 bootstrap/measured-operands.mjs --handoff-transaction
node --max-old-space-size=2450 tests/handoff-transaction.mjs --compiler
node tests/successor-consumer.mjs --handoff-transaction
node tests/identity-browser.mjs --handoff-transaction
node --expose-gc tests/stage.mjs --bundle build/handoff-transaction.json
```

On each engine the test uses a fresh `prism_verify_testnet` result
including the 53 inventory entries, with an isolated ledger. Fixture
data supplies the revision binding and successor endpoint. An unchanged
batch produced the expected receipt and telemetry. The controller
refused ten changes during attachment, three during graph evaluation
and a supplied verification signal. A copied or edited admitted receipt
failed the identity check. The test recorded zero ledger posts.

The verifier refused four altered consumers, two weakened steps and a
missing compiler guard. Both engines rejected a rebuild with a weakened
commit rule. The independent attachment checks rejected 37
cases. Chromium rejected 16 identity receipt substitutions and handled
revocation, unavailability and recovery. Both staging suites passed 86
checks each. These tests do not establish final publisher admission.
