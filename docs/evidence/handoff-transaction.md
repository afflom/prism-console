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

## Independent review of the changed handoff functions

I wrote the first handoff models, so #8's reviewer approved 50 of the 58 callbacks on `1b420669`
and `823780b8`. Their bodies and the 42 steps have not changed since. This review covers the eight
that Alex's side changed after it: `checkedGraphOperations` and its `current`, `attachSuccessor`
and its `text`, `hash` and `check`, `admittedReceipt`, and `stageParts`.

[The test](../../build/dispatch-model/tests/graph-operations-review.mjs) runs the served functions
with a graph from the kernel. The revision binding and the successor reply are fixtures. I wrote
the conditions out again in the test and compared every answer.

- **3,000 damaged sessions and 12 single faults:** no wrong answer. 449 were allowed. A refused
  session admits nothing, changes nothing and sends at most one evaluation and one lookup.
- **An allowed release** gets the exact receipt, bundle and telemetry. A copy or an edit of its receipt
  is not admitted.
- **47 of 59 rules decide alone.** Without the rule, a damaged release gets through. The other 12
  repeat another rule or test a constant, so removing one alone changes nothing.
- **Parts:** 20,000 random texts rejoin to the same bytes, stay within the limit, never split a
  character and never cut a `uor://` name.

Two points that change no answer:

- The `ready` step is no longer used. The model still shows it, so an editor could change a rule
  that decides nothing.
- `covers standards subject` in `standards` can never fail, because `attachSuccessor` writes the
  subject into the standards itself.

One limit: if one `uor://` name runs straight into the next (`uor://auor://b`), a cut can fall
inside the first. No name in the console does this, and the test checks that.

What stays in code: the order of the steps, the 64-character ledger form, that the new subject
differs from the reviewed one, and that the two documents are read in the order of
`policy.evidence`. I accept these as protocol, and the eight callbacks as adapters to the model.

The group is recorded as reviewed on three images only: `1b67562f`, `36d25810` and the combined
`263051a0`. Any other image keeps it open. On `263051a0` the 14 callbacks that were left are now
covered: 613 application callbacks remain, was 627, and 20 application groups have any, was 21. This is not runtime admission. Chromium and a live Testnet were not part of it.

```sh
node --max-old-space-size=2500 tests/graph-operations-review.mjs 3000 0/4 build/transaction-editor.json
```

Run parts `0/4` to `3/4`, about a minute at once.
