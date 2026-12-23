# Independent review of the routed handoff

The review covers two builds of the controller and worker from #8.

| Build | SHA-256 | Bytes before evidence |
| --- | --- | ---: |
| routed-headers | `6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9` | 8,351,656 |
| routed-text | `dad17f6fd7b7310f7b06d372998f246dc63bc9b552a41cc4a459b5c1dd2c818f` | 8,304,815 |

Both serve the same controller (`fe19077d`) and worker (`a72cb071`).
The full image digest covers the surrounding code and model projections.
A single unrelated byte change drops all 77 classifications. A future
build can reuse these tests to establish which sites are unchanged.

## What the review covers

* The [prior inventory](clock-sites.json) and the three authority helpers
  account for 22 browser and 16 worker sites. The test compares each
  callback with the source bytes at its reported location and checks the
  enclosing declaration. Both worker inventories must agree. Moving any
  site outside its declaration must fail.
* The [original handoff review](release-sites.json) describes 53 sites.
  Of these, 44 retain the same 17 enclosing functions, callback bodies
  and relative offsets. They interpret the 42 review steps, move bytes,
  apply the supplied standards contract and prepare protocol messages.
  Five are already in the browser count above. The other 39 receive
  interpreter credit. Changing the same function in the library and
  served controller must still fail for each of the 17 functions.
* In the current group of 60, 15 sites remain application decisions.
  These are eight in `checkedGraphOperations`, six in `attachSuccessor`
  and one in `admittedReceipt`. The digest helper inside the first
  function retains its separate crypto classification. This review gives
  no new credit to the effect router, custody changes or other builds.

The tests execute each controller's functions against its own projected
rules. They vary the receipt minimum, reject missing, repeated, failed
and out-of-range standards results, and split and rejoin a 100,000-byte
UTF-8 asset. Both 38,500 and 38,501 byte limits produce complete segments
of 38,500, 38,500 and 23,000 bytes. Reversing the parts changes the bytes.

The result on each build is 626 application and 243 generic callbacks,
869 total. All 21 application groups still have work. The review leaves
publisher admission and release approval open.

## Reproduce

Use the [authority builds](authority-sites.md) and the
[text projection](named-text-test.md) from `build/dispatch-model`.

```sh
node tests/authority-helpers.mjs --peer-address
node tests/authority-helpers.mjs --routed
node tests/routed-handoff.mjs
```

## Separate device storage review

Both engines reproduced the [device storage build](authority-sites.md#device-key-persistence-before-enrollment)
`cc6c9f96b9987a6790b932ae95aa2777bd2d8461bf5466dd1c90a7b9ed77163e`.
Run `node tests/custody-commit.mjs` with that image and its parent.

On that exact build the five IndexedDB functions own all 26 callbacks
in the storage group. They open the database, read values, insert keys,
write metadata and enumerate or append vault entries. The append path
receives the key and activation choice from the caller, checks the
stored values and waits for the transaction to commit. The enrollment
and selection decisions remain outside that group. Changing an unrelated
asset returns all 26 callbacks to the application inventory.

Chromium refused eight persistence faults, two failed reads and a
duplicate insertion. Four nonextractable keys signed after reload.
Eight changes and six combinations of old and new code failed the
controller checks. With a simulated issuance, both a normal vault and
an older keypair without a vault index kept the selected key through
a second enrollment attempt and reload. Both keys remained available
and the original signed successfully. The test stops at the request
to prepare enrollment and makes no provider or publisher calls.

## Projected successor and corrected authority partitions

Both engines reproduced the two builds in this review.

| Build | SHA-256 | Bytes before evidence |
| --- | --- | ---: |
| authority-parts | `91c8d15c1083d7d51454d4a52e81992be7278a6c820269e55419d6dbeabbe4d2` | 8,358,540 |
| authority-text | `d96a42f5adce09312cc5270389e938c03bc409909e652c2dd8a6a31c022d3548` | 8,311,703 |

The consumer test compares the controller, worker, handoff model
and partition rules across these two builds. Both use the model for the attachment endpoint, transport,
evidence, reply predicates and receipt comparison. The two controller
functions apply those predicates and bind the result to the live release
and the browser's admitted receipt. The partition adapter interprets
the prefix and alphabet from the file rule.

From `build/dispatch-model`, start with the
[device storage build](authority-sites.md#device-key-persistence-before-enrollment).

```sh
node bootstrap/measured-operands.mjs --successor-policy
node --max-old-space-size=2650 tests/successor-policy.mjs
node bootstrap/measured-operands.mjs --authority-parts
node tests/authority-parts.mjs
node bootstrap/measured-operands.mjs --authority-text
node tests/successor-consumer.mjs
for image in --authority-parts --authority-text
do
  node tests/authority-helpers.mjs "$image"
  node tests/custody-commit.mjs "$image"
  node tests/routed-handoff.mjs "$image"
done
```

The consumer test runs the emitted functions of cc6c9f96,
9571739d, 91c8d15c and d96a42f5 with a simulated endpoint. It independently assembles
the expected asset bytes, receipt, identity and standards values and
compares the exact outgoing request. All four controllers refused
the same 37 cases apiece. These include nine failed documents with
recomputed final hashes and two changes during the request. A copy of
an admitted receipt and a subsequent mutation of the original both
failed. The browser storage test also passed on both reviewed builds with both
existing account formats.

The partition test reproduces the truncated authority on 9571739d,
checks the correction against those same bytes and verifies 160 shifted
boundaries. The earlier image is retained for regression only.

On each reviewed build, 49 handoff sites match the 19 reviewed functions. All 19
coordinated substitutions failed. Five sites already have specific
labels among the 38 browser and worker primitives. The additional 44
sites and the 26 storage callbacks bring the total to 256 generic and
619 application callbacks. The eight remaining application callbacks
in the handoff group belong to `checkedGraphOperations`. An unrelated
asset change restores all 58 handoff sites to the application inventory.
The 21 remaining groups still require review or model changes before
runtime admission. This run makes no publisher submission.
