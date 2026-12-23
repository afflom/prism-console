# Bounded kernel head checks

Use `installHeadCoverage(source,lib,host)` from bootstrap/head-coverage.mjs
after installing the staging inventory rules from #45. It updates the head,
signature coverage and chunk ordinal expressions together. The 512-tag
total limit from #45 remains in place. Each lookup group contains at most
64 tags. Only successful signature coverage proceeds to the next group.
The signed chunk index and count refer to the original head throughout.

To reproduce the [checkpoint results](head-coverage.json), build
compact-browser.json at #8 commit 2152212440262e16ae49280457557f35eae68a12.
Build the offline f200541f package at #35 commit cead518. From this checkout's
build/dispatch-model, set ADMISSION to #8's absolute build/dispatch-model
directory and SLOT to the absolute package directory.

```sh
node --max-old-space-size=2400 bootstrap/head-coverage.mjs --bundle "$ADMISSION/build/compact-browser.json"
node --expose-gc tests/stage.mjs --bundle build/head-coverage.json
node --max-old-space-size=2300 tests/head-coverage.mjs "$SLOT"
```

The resulting image is 8,356,731 bytes, an increase of 2,909 bytes. Each
engine passed 86 staging checks. The checkpoint test partitions these exact
bytes into 220 chunks. It signs each staged statement with a disposable
Ed25519 key and writes it to the #35 SQLite adapter. After a cold reopen,
the #35 translator executes the read effects from this image's kernel.
The test starts at phase 27 with a synthetic signed head and pinned map.

Both engines checked 64, 64, 64 and 28 tags before returning the envelope
hash requests. Malformed and oversized heads stopped at phase 27. A missing
last tag stopped at 28. A repeated tag, swapped final pair or unpinned last
chunk stopped at 29. A failed final signature verdict stopped at 30.
These checks cover the head continuation only. They do not exercise compact
submission, queue reconstruction, promotion or live publisher acceptance.
