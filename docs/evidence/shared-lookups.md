# One read for a repeated lookup

Many compiler services are chains of branches that look the same value up again for
each test, often in a table written out each time. The
[pass](../../build/dispatch-model/bootstrap/shared-lookups.mjs) reads the value once,
in front of the chain, and uses that local in the rest of it. It frees space for the two
evidence documents.

| Image | SHA-256 | Bytes | Left |
|---|---|---|---|
| Before, from [signing-journey](signing-journey.md) | `59bc5508…` | 8,350,507 | 38,100 |
| After | `6144c49f…` | 8,334,735 | 53,872 |

On `38e45931…`, which also has the `executeMachine` step, it gives `f35c9c99…`, 8,336,022
bytes with 52,585 left. That image passed the same undo check and 86 staging checks on
both engines.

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
[report](shared-lookups.json).

- Undoing the pass gives back every service exactly. Only their layout digests and the
  library digest differ otherwise.
- The old and new compiler got the same 44 damaged workspaces. Every reply was the same,
  byte for byte: 20 built and 24 were refused, for 14 different reasons.
- Both produce the same nine built-in guest modules.
- Replacing any one of the 38 shared values by nothing changes the rebuilt image, so the
  comparison does see each of them.
- Both engines reproduce the image, and each passed all 86 staging checks.
- #30's journey passed with the native engine on a private copy of the image.
- Open groups stay at 22, with the same 706 callbacks. Not run: Chromium, since the console
  bytes are the same.

No review approval carries over to this image.

## Reproduce

Run it last, after [signing-journey](signing-journey.md), from `build/dispatch-model`:

```sh
node --max-old-space-size=2600 bootstrap/shared-lookups.mjs --bundle build/signing-journey-combined.json --out build/shared-lookups.json
node --max-old-space-size=2300 tests/shared-lookups.mjs --cases 48
node --max-old-space-size=2600 tests/shared-lookups.mjs --portable
node --max-old-space-size=2300 tests/shared-lookups.mjs --coverage --part 0/1
node --expose-gc tests/stage.mjs --bundle build/shared-lookups.json
```
