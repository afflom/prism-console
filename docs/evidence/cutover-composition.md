# Reproduce the four changes together

The review build `9cd89c0fa91e79fbd56410ab898f821f41a5f06990d05970af5d7426e5b62b5e`
combines the stage plan, namespace page, v7 account session and journey
readback flows on the signing reader `d8319ec2`. Both engines emitted the
same 8,126,717 bytes. A second build from the pinned input matched. The
assembler changes the four compiler checks together before applying the
model changes. It checks the exact v5 account model and both previous
controller fragments before installing v7.

Use the reader-signing fixture from the browser branch at 844ef56 and
the issuer-transport comparison fixture at e78f20a3. From
build/dispatch-model, put both JSON files in build and run

```sh
node bootstrap/measured-operands.mjs --cutover
node tests/namespace-page.mjs --cutover
node --expose-gc tests/stage.mjs --bundle build/cutover.json
node tests/installed-intents.mjs --cutover
node tests/personal-launch.mjs --cutover
node tests/journey-readback.mjs 12000 build/issuer-transport.json build/cutover.json
```

The composition comparison checks the whole source, the four changed
guards, controller statements and the exact retained approvals. The
worker and runtime declarations remain unchanged. Sixteen earlier
approvals involved changed code. The other 632 match their owners,
bodies and categories. Local review reports 188 open sites. Neither
runtime claim is enabled by these measurements.

* Each engine checked 17 script chunks and 86 frame, statement and
  model conditions. The namespace tests covered seven outcomes, 16
  stale replies and nine changes to policy.
* Isolated Chromium exercised 163 listeners and 33 row controls. It
  identified 95 omissions and attributed 315 faults. All six installed
  launch routes handled a refused call and a valid retry. Refused events
  and resets preserved the existing stage.
* The readback comparisons ran 89,079 sessions with zero unexpected
  differences and 1,247 earlier refusals or equivalent verdicts. The
  harness now loads the model constants as data without following names
  embedded in their text as though they were code dependencies.

The stage input still accepts an executed event without a transition
as state minus one. A refused call is a different case. Recheck the
missing-transition fix before selecting a release build. This unbound
image supplies no independent evidence or release approval. Do not
reuse earlier reports, staging records or proposal references for it.
