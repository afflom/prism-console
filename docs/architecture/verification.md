# Verification

Checks the result without trusting whatever produced it.

**Files.**

- [`verifier/`](../../build/dispatch-model/verifier/) reconstructs outputs and expected answers by its own route. [`WORKSPACE-REVIEW.md`](../../build/dispatch-model/verifier/WORKSPACE-REVIEW.md) explains a full independent review.
- [`tests/`](../../build/dispatch-model/tests/) runs a bundle on two engines, native WebAssembly and the portable interpreter, with a simulated ledger. `runtime.mjs` and `fixtures.mjs` are the shared setup.
- [`docs/evidence/`](../evidence/) records what ran for each migration task, and [`docs/acceptance/`](../acceptance/) records what each task had to show.
- [`.github/workflows/contributor.yml`](../../.github/workflows/contributor.yml) lists what runs on a pull request.

**Rule of thumb.** Expected values come from the reviewer or the pinned parent, never from the bundle being checked. Say whether a run used the local fixture or a real installation, because one cannot stand in for the other.

**Belongs elsewhere.** A failed check is fixed in the component that caused it.
