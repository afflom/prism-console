# One read for a repeated lookup

Many compiler services are chains of branches that look the same value up again for
each test, often in a table written out each time. The
[pass](../../build/dispatch-model/bootstrap/shared-lookups.mjs) reads the value once,
in front of the chain, and uses that local in the rest of it. It frees space for the two
evidence documents.

| Image | SHA-256 | Bytes | Left |
|---|---|---|---|
| Before, from [signing-journey](signing-journey.md) | `d6930412…` | 8,350,831 | 37,776 |
| After | `9ce3aad1…` | 8,335,059 | 53,548 |

The complete [measured image](measured-profile.md) uses this pass too.

The account profile step (19,941) and the evidence documents (about 29,500) need about
49,500 together, so both fit after this pass. They did not fit before it.

## What it changes

38 lookups in 25 `compiler.*` services. It moves a lookup only when all of these hold:

- the chain always makes that lookup first, before any choice, so nothing extra is read;
- it reads only inputs, tables, items, types and lengths, never a call or the context;
- no local in between gives the same words another value.

No service outside `compiler.*` changes, and neither do the console, the edge translator
or the tool manifest. Services that a review compares as a whole are left out. So are 11
services with a lookup that a rebuild does not use, because this test could not prove them.

## Same compiler as before

The [test](../../build/dispatch-model/tests/shared-lookups.mjs) wrote this
[report](shared-lookups.json). It now also changes the identity rules, which this pass
does not touch.

- Undoing the pass gives back every service exactly. Only their layout digests and the
  library digest differ otherwise.
- The old and new compiler got the same 44 damaged workspaces. Every reply was the same,
  byte for byte: 20 built and 24 were refused, for 14 different reasons.
- Both produce the same nine built-in guest modules.
- Replacing any one of the 38 shared values by nothing changes the rebuilt image, so the
  comparison does see each of them.
- Both engines reproduce the image, and each passed all 86 staging checks.
- #30's journey passed with the native engine on a private copy of the first version of
  this image, and with both engines on the complete measured image.
- Open groups stay at 22, with the same 706 callbacks. Not run: Chromium, since the console
  bytes are the same.

No review approval carries over to this image.

## The wide pass

`--wide` also moves a lookup in front of a list of tests (`$all`, `$any`) or a comparison.
The rules are the same: the list always makes that lookup first, and undoing the pass
gives back every service. The plain pass is unchanged, so `1b420669` still reproduces.

| Input | Output | Bytes | Left for both documents |
|---|---|---|---|
| Plain, [measured image](measured-profile.md) | `1b420669…` | 8,359,171 | 29,850 |
| Wide, same input (`--ownership-wide`) | `823780b8…` | 8,341,887 | 47,134 |
| Wide, `d6930412…` | `bda3ff1c…` | 8,317,771 | |

It changes 82 lookups in 34 `compiler.*` services. The same tests ran on it
([report](shared-lookups-wide.json)):

- The compilers before and after gave the same replies for 100 damaged workspaces. 56 of
  them change one identity rule or give two identities the same domain, because the wide
  pass changes the service that checks those rules. 49 of these were refused. The other
  seven add an unknown field to a rule, which the compiler accepts before and after.
- Blanking a shared value changes the rebuilt image or the answer to a broken rule for 81
  of the 82. The last one, `p` in `compiler.rangePlan`, belongs to a check that an earlier
  check always answers first, so no input can show it. Only the undo proof covers that one.
- On `823780b8`, both engines reproduce the image and pass 86 staging checks each, #31's
  ownership review passes 37 baseline and 26 fail-closed cases, and #30's journey passes
  on both engines on a private copy (`31f41014…`).
- Open groups stay at 22, with the same callbacks as `1b420669`.

## Reproduce

Run it last, after [signing-journey](signing-journey.md), from `build/dispatch-model`:

```sh
node --max-old-space-size=2600 bootstrap/shared-lookups.mjs --bundle build/signing-journey-combined.json --out build/shared-lookups.json
node --max-old-space-size=2300 tests/shared-lookups.mjs --cases 48
node --max-old-space-size=2600 tests/shared-lookups.mjs --portable
node --max-old-space-size=2300 tests/shared-lookups.mjs --coverage --part 0/1
node --expose-gc tests/stage.mjs --bundle build/shared-lookups.json
node --max-old-space-size=2600 bootstrap/shared-lookups.mjs --wide --bundle build/signing-journey-combined.json --out build/shared-lookups-wide.json
node --max-old-space-size=2300 tests/shared-lookups.mjs --cases 48 --child build/shared-lookups-wide.json
node --max-old-space-size=2400 bootstrap/measured-profile.mjs build/signing-machine.json build/measured-wide.json --ownership-wide
```
