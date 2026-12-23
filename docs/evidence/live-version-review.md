# Reviewing a graph change after promotion

This is a separate successor to the 5f55d2ca combined issuer and browser
checks build. From build/dispatch-model, with that build in build/ and
the test dependencies installed, run

```sh
node --max-old-space-size=2700 bootstrap/measured-operands.mjs --live-version
node tests/live-version-review.mjs
node tests/effect-dispatch-review.mjs 40000 build/live-version.json
node tests/signing-adapter-review.mjs build/live-version.json
```

Native and portable rebuilt the same 8,350,001 bytes, SHA-256
`4381b08108de40760763a26e5b04432b5764419dddb11b37ee9278ce1cee71ba`.
The remaining 38,606 bytes precede the witness and transcript.

The original worker stopped the enrolled user's prepareGraphDeltaStatement
twice at its 32-iteration limit after a real promotion. Diagnostic tracing
found 35 effects and a response on iteration 36. The request loop now
allows 48 iterations, leaving 12 beyond that observation. The preview
loop retains 32. The regression compares the complete emitted worker
against the parent with only these bound changes. All 62 policy changes
were observed across 40,000 effects. The signing adapter checked 20
requests, 96 schedules, 38 steps and seven controls with 80 refusals.

For a graph proposal, the live version and revision form the parent.
The installed version remains the floor. The installed default applies
at that floor. For later canonical versions the browser independently
recomputes the next minor version with patch zero and verifies the
worker's statement and receipt. Artifact proposals still require the
installed parent, explicit successor and staging evidence. Approval
and promotion re-read the same revision and version before signing.
The emitted checks refused a stale revision, changed patch on the
same parent, wrong target, explicit graph override and locked custody.
No new host review credit or publisher acceptance is implied.

The #27 Chromium driver confirmed the sequence on these bytes. It
stored a private draft at 1.52.0, performed an independent signed
promotion to 1.53.0, confirmed the rebase and found the exact 1.54.0
proposal and operations in the queue. The initial attempt with an
unissued member failed. The success used a disposable directory entry
for the browser's own enrolled key with contributor scope. The ledger
was in memory. The rebased proposal was left in the queue.
