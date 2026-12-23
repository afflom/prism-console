# Write a path as one lookup

A rule can read `frame.reply.checkpoint` as a lookup inside a lookup, or as one lookup with two
steps. The compiler lowers both to the same calls. This
[step](../../build/dispatch-model/bootstrap/flat-paths.mjs) writes the short one:

```json
{"$get":[{"$get":[{"$input":"frame"},"reply"]},"checkpoint"]}
{"$get":[{"$input":"frame"},"reply","checkpoint"]}
```

| Image | SHA-256 | Bytes | Left |
|---|---|---|---|
| Before, [`--interaction-rules`](interaction-rules.md) | `9ad31f1b…` | 8,350,642 | 37,965 |
| After, `--flat-paths` | `4ae6785b…` | 8,329,088 | **59,519** |

It frees 21,554 bytes. The two evidence documents need about 29,100, so about 30,400 are left for the open
parts of #8.

## Proof

**The compiled kernel is the same, byte for byte.** So every service gives the same answer to
every input, and no comparison of answers is needed.

[The test](../../build/dispatch-model/tests/flat-paths.mjs) also checks that:

- the source differs in 1,658 lookups in 170 services and in nothing else, and each still reads the
  same path;
- the library differs only in the digests of those services;
- the console, the edge translator and every asset without a digest or size of the source are the same;
- the release review gives the same counts, 765 application and 148 generic callbacks.

With one step of one path changed, the test fails. Both engines reproduce the image. It passes 86 staging
checks per engine and #31's ownership checks (37 and 26).

Five services keep their form, because the release review compares them as a whole:
`account.progress`, `compiler.edgeHost`, `compiler.controller`, `compiler.assetDocuments` and
`compiler.witnessAssignment`.

#30's private handoff journey passes in full on both engines, on private copies of
`352aa7f3…` and `6d0bb02f…`. 36 altered reports were refused each time.

## Reproduce

```sh
node --max-old-space-size=2600 bootstrap/measured-operands.mjs --flat-paths
node --max-old-space-size=2600 tests/flat-paths.mjs
```

`installFlatPaths(source,lib,host)` works on any later image, so it can go last. The build stops if
the kernel changes.
