# Account profile with shared compiler lookups

Start with the [clock effects image](clock-effects.md) at dd2c1fdb.
Set HANDOFF and ACCOUNT to the absolute build/dispatch-model directories
of migration/handoff-model at 76f6df61 and migration/account-profile at
a6cbb4d. Run from the #8 build/dispatch-model directory with fresh output paths.

```sh
node "$HANDOFF/bootstrap/signing-journey.mjs" --bundle build/clock-effects.json --out build/signing-combined.json
node "$HANDOFF/bootstrap/edge-machine-callbacks.mjs" --bundle build/signing-combined.json --out build/signing-machine.json
node --max-old-space-size=2400 bootstrap/measured-profile.mjs "$ACCOUNT" "$HANDOFF" build/signing-machine.json build/measured-profile.json
node --expose-gc tests/stage.mjs --bundle build/measured-profile.json
```

The first two steps produce 59bc5508 and 38e45931. The composition applies
the profile model and then shares lookups in 25 compiler services before
emitting a new kernel. The new kernel reproduces the same image on native
and portable engines. Both passed 86 staging checks each.

| Image | Bytes | Bytes available below 8 MiB |
| --- | ---: | ---: |
| 38ac09531fc27473580d7e29480aae1e1e5f589f8b22358f5bc518fc1be5a927 | 8,357,335 | 31,272 |

This is the measurement before evidence attachment. It has no new adapter
approval, transcript, standards witness or publisher ledger conversion.
