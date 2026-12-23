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
node tests/readback-adapters.mjs
node --expose-gc tests/stage.mjs --bundle build/cutover.json
node tests/installed-intents.mjs --cutover
node tests/personal-launch.mjs --cutover
node tests/journey-readback.mjs 12000 build/issuer-transport.json build/cutover.json
```

The composition comparison checks the whole source, the four changed
guards, controller statements and the exact retained approvals. The
worker and runtime declarations remain unchanged. Sixteen earlier
approvals involved changed code. The original 632 retained approvals
and eight subsequent stream reviews match their owners, bodies and
categories. The additional 22 readback checks bring this image to 662
reviewed sites and 158 open. Neither runtime claim is enabled by these
measurements.

The browser forwards 17 projections to named model flows. The tests
check the exact arguments, runner, output and error propagation on the
emitted functions. They also cover the four interpreter functions and
the nested timer, including denied local writes, temporary variable
restoration, nested returns, fallthrough and asynchronous results.
Changes to a digest or location failed in all 44 negative cases.
The enclosing readbackAct still selects observeContinuity for an
unmapped journey kind. Its decision remains outside the review.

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

## Agent session and receiver checks on 9cd89c0f

From build/dispatch-model run
`node --max-old-space-size=3536 tests/account-flows-session.mjs --cutover`.
The comparison uses the actual v5 parent and v7 child. Six account sites
changed, including the audience listener. Of the 41 account approvals
on the parent, 39 are still byte-identical and retained. The test also
checks the account schema and editable bounds.

In 8,000 native sessions the only eight changes in outcome were
intentional stale or absent identity cases. Six targeted session checks,
59 model substitutions and four forbidden write cases passed. The
compiler refused ten altered account models. The verifier refused
changes to all 29 account functions.

The [archived 1.51.0 receiver](https://github.com/afflom/prism-console/pull/38#issuecomment-8010259299)
attempted 390 disposable records with 214 bundle parts. It verified 387
and refused the runtime declaration, standards witness and capability
transcript. The inventory digest was null. No live submission occurred.
Use the selected-image readback from #38 at c06336d5 with the bridge at
ff61172c and this build's full digest to reproduce the refusal.

## Join account setup and the missing-transition fix

`--cutover-setup` installs five changes on `d8319ec2`: the stage of
`2f992d5b`, whose advance needs a real transition, the namespace page, the v7
account session, journey readback, and account setup with the identity check
(`fe4c0693`, see [setup-flows](setup-flows.md)). `9cd89c0f` stays as it is.

| | |
|---|---|
| Image | `3eb80adff31555b29a5df2cbc29ee27355c1891fbd7d9abbf301c17a65ac7de1` |
| Bytes | 8,149,568, with 239,039 free |

```sh
node bootstrap/measured-operands.mjs --cutover-setup
node tests/cutover-setup.mjs
node --expose-gc tests/stage.mjs --bundle build/cutover-setup.json
node tests/account-setup.mjs 12000 --flows build/reader-signing.json build/cutover-setup.json
```

`tests/cutover-setup.mjs` needs `reader-signing`, `cutover`, `stage-transition`
and `setup-flows` in `build/`.

* Each of the 380 statements of the console is, byte for byte, the statement of
  one of the three builds above. No function is changed by both account setup
  and one of the others. The worker is that of `d8319ec2`.
* The source has the rules of those builds, their compiler checks and another
  library digest. Nothing else differs.
* 663 approvals: the 658 of `9cd89c0f` that still apply, and the five for the
  corrected stage, whose bodies are the ones that were replayed on `2f992d5b`.
  Only the approval of `deskRun` and those of the functions that account setup
  replaced are gone. 145 callbacks are open, against 158 on `9cd89c0f`.
* Both engines passed 17 script chunks and 86 frame, statement and model checks.
* Account setup ran 12,000 sessions against `d8319ec2` on this image: none
  different, and the same 56 with other words as on `fe4c0693`.

Not run on this image: Chromium (`installed-intents.mjs --cutover-setup` is
ready), the readback and agent session comparisons, the receiver and a live
client. The first point above is why their results on `9cd89c0f` should hold.
