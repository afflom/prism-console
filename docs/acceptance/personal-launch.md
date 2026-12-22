# Verify and launch a personal app against its exact receipt (J-28)

Verify the actual bytes and model entering App Stage from every launch path.

## Acceptance scenarios

- Discover the published app in the drawer, pin it to Home and Dock, then reopen and decrypt after sign-in.
- Check body, target, model digest and executing module against the receipt before rendering. Exercise a real state transition in the sandbox.
- Substitute content, model, media type, target and execution bytes separately. Each mismatch must prevent rendering and execution.

## Evidence for review

Supply J-28 per-launch-path outcomes, receipt comparisons and proof that each altered input produced no stage.

## Starting points

- [src/personal-journey.js](../../build/dispatch-model/src/personal-journey.js)
- [src/boot-machine.js](../../build/dispatch-model/src/boot-machine.js)
- [verifier/personal.mjs](../../build/dispatch-model/verifier/personal.mjs)
- [tests/personal.mjs](../../build/dispatch-model/tests/personal.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
