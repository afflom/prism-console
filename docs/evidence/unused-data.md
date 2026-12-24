# Unused constant data

The compiled kernel still carried the constant text and tables of the Rust
program that it replaced. All 832 functions come from the model now, and the
texts that they use are written by the compiler at other addresses. This step
keeps four short parts of the old data and drops the rest.

| | Before | After |
|---|---|---|
| Image | `abf14aef` | `ed641a93456c5286920e74fc1592173aadc2f19239c74288f8e8b0980b4f713c` |
| Bytes | 8,351,837 | 7,973,224 |
| Free | 36,770 | 415,383 |

From build/dispatch-model with drawer-order.json built, run

```sh
node --max-old-space-size=2850 bootstrap/measured-operands.mjs --unused-data
node --max-old-space-size=2850 tests/unused-data.mjs
node --expose-gc --max-old-space-size=2600 tests/stage.mjs --bundle build/unused-data.json
```

## What stays the same

- Every section of the kernel but the data section, byte for byte. That
  includes all code, and the addresses in it.
- Both served script files, so all 538 site approvals and all 339 open
  callbacks carry over. `reviewedAs` in `verifier/unused-data.mjs` ties this
  one image digest to its parent for that.
- The layout of the run-time areas. They still start at 2161944, where the old
  data ended.

Both engines rebuild the same image. Each passed 15 script parts and 86 stage
checks.

## Nothing reads the dropped bytes

`verifier/watched-kernel.mjs` makes a copy of a kernel that checks the address
before every load, every copy and each text or byte array that the host takes
from memory: 44,073 places. The copy stops at the first read of a watched
range.

- With the dropped ranges watched, a full rebuild gives the same bundle and
  stops nowhere. With a range that is read, the same copy stops.
- `tests/watched.mjs` puts the same check under any other test. On the same step
  over `e78f20a3`, 65 commands of `tests/check.sh` started 215 kernels under it
  with no read of a dropped byte. Many of those commands need older images or
  tools that weren't there, so this shows reads and not that the tests pass.
- The constants in the code that fall in a dropped range are sizes and
  limits. Three more are addresses for the two failure functions, which stop
  without reading them.

The check sees the paths that run, not every possible path.

## What it needs

- **An independent reviewer.** `memory.template` in the runtime interface
  lists the data, so its rows and digest change. The author can't approve that.
- **The independent assembly**, which I didn't run. `verifier/services.mjs` now takes
  the end of the old data from a constant instead of the data itself.
- **A new measurement** if this becomes the shared image.
