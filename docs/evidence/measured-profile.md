# Account profile with shared compiler lookups

Start with the [clock effects image](clock-effects.md) at dd2c1fdb.
Run from the #8 build/dispatch-model directory with fresh output paths.
The source and verifier changes from 76f6df61 and a6cbb4d are included.
No checkout of either earlier branch is needed.

```sh
node bootstrap/signing-journey.mjs --bundle build/clock-effects.json --out build/signing-combined.json
node bootstrap/edge-machine-callbacks.mjs --bundle build/signing-combined.json --out build/signing-machine.json
node --max-old-space-size=2400 bootstrap/measured-profile.mjs build/signing-machine.json build/measured-owner.json --ownership
node --expose-gc tests/stage.mjs --bundle build/measured-owner.json
node --max-old-space-size=2400 bootstrap/measured-profile.mjs build/signing-machine.json build/measured-profile.json --gap-control
node --expose-gc tests/stage.mjs --bundle build/measured-profile.json
```

The first two steps produce d6930412 and eafca4c1. The composition applies
the profile model and then shares lookups in 25 compiler services before
emitting a new kernel. The new kernel reproduces the same image on native
and portable engines. Both passed 86 staging checks each.

| Image | Bytes | Bytes available below 8 MiB |
| --- | ---: | ---: |
| 1b420669d0d602fe533d1515da5f2928326242d7d111b4acdd91254b98e9f7ef | 8,359,171 | 29,436 |
| 9aa52b4b15a1875f57430cd1eb7def39bf0a67becd327f20a115283a303d530b | 8,357,659 | 30,948 |

This is the measurement before evidence attachment. It has no new adapter
approval, transcript, standards witness or publisher ledger conversion.

Use 1b420669 for subsequent measurements. It replaces 85172702, whose
console could be refused when staged. See the fault described in
[signing-journey](signing-journey.md). The gap control 9aa52b4b replaces
38ac0953 and is an explicit negative control. It fails all 26 malformed or unavailable
ownership reads. The corrected build preserves the existing lookup
continuations and validates the index and account arrays using their
actual binding names before compiling. It passed all 37 baseline and
26 fail-closed checks in #31 at a945f6c5. Both engines passed all 86
staging checks on the corrected image.

With draft-signing.json at 66341217, run these local controls. The
independent #31 reader is optional for reproducing the #8 build.

```sh
node bootstrap/account-profile.mjs
node tests/account-profile-review.mjs
node tests/measured-profile.mjs
node "$REVIEW/tests/account-ownership-review.mjs" build/measured-profile.json --expect-gap
node "$REVIEW/tests/account-ownership-review.mjs" build/measured-owner.json
```

The runtime reviewer reconstructs the ordered controller from enabled
models. The profile branch precedes handoff, whose tail includes signing
when enabled. It rejects missing, duplicated, reordered, unknown and
misdirected branches and changed rules. The two combined images still
have 22 unresolved groups and 670 callbacks classified as model targets.
