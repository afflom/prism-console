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
