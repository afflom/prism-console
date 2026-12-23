# Four export bindings and the event stream clock

The source model [edge-calls.json](../../build/dispatch-model/models/edge-calls.json)
names the kernel exports for claims, sessions, permissions and finalization.
The keepalive interval belongs to the event stream. It has no connection
to the release cache lifetime. The translator reads all five from the
compiler projection. No change to the public Wasm interface is needed.

This is a separate experiment on fe8d04ec from [the selection build](selection-integration.md).
The first rebuild installs the compiler change. The next rebuild uses that
compiler to emit the declaration. Both must have identical Wasm, and the
second must emit the complete model.

```sh
node bootstrap/edge-calls.mjs
node tests/edge-calls.mjs
node tests/edge-calls.mjs --portable
node tests/edge-call-inventory.mjs
node tests/call-site-comparison.mjs
node --expose-gc tests/stage.mjs --bundle build/edge-calls.json
```

The [independent review](https://github.com/afflom/prism-console/pull/8#issuecomment-7977993601)
approved the [five emitted sites](edge-calls.json) and 30 prior callbacks
for the exact 378ec355 image and module pair. The [35 approved identities](call-sites.json)
include each enclosing function. The test removes all decisions and replays
them, then checks changed names, locations, digests and three image substitutions. Both inventories
check the full consumer and reject each of five changes made simultaneously to
the library and emitted code. Both engines enforce the reviewed release and
call plans in one check to stay within the eight-check limit.

The test substitutes a distinct callable per role and a different clock in
memory to prove that the consumer reads each field. It exercises abort before
start, abort after a tick, cancellation and write failure at both intervals.
The actual compiler must refuse each of the five unauthorized model changes.

Both native and portable runs rebuilt 378ec355 exactly, refused five model
substitutions and passed the four adapter and eight stream cases. Both passed
86 stage checks. This is an intermediate image for review, with 638 application callbacks
still open. The parent selection build continues to reproduce its admission report.

## Editable keepalive

On top of 378ec355 the optional editor build adds setStreamKeepalive.
The default is 15 seconds. The experimental control allows 15,000 through
30,000 whole milliseconds. The release refresh remains independently
bounded from 60 to 300 **seconds**. The editor uses the shared range table
and selects the direct runtime targets by operation, keeping the existing
expression and binding limits. The verifier pins each compiler check
separately. The old compiler still accepts only the original clock.

```sh
node bootstrap/stream-clock.mjs
CHROMIUM=/usr/bin/chromium node tests/draft-signing-browser.mjs --stream-clock
node --expose-gc tests/stream-clock.mjs
node --expose-gc tests/stream-clock.mjs --portable
node tests/stream-clock-review.mjs
node tests/call-site-comparison.mjs --stream-clock
node --expose-gc tests/stage.mjs --bundle build/stream-clock.json
```

Chromium previewed the 20,000 ms operation. Both engines changed
cda5d650 to 53776559, with the emitted consumer scheduling a tick at
20,000 ms. The translator changed only in that number. Both engines
refused malformed values and exercised the two boundaries and adjacent
invalid values of four controls. The independent reader checked nine
pairs of clock and refresh values, rejected 13 substitutions and matched
the entire release model across the edit. Both stage runs passed 86 checks.
The [35 callback comparisons](clock-sites.json) are for independent review.
[Independent review](https://github.com/afflom/prism-console/pull/8#issuecomment-7978344881) approved the same 35 sites on this exact default image. The two browser digests are paired with their respective whole images and the same edge digest. Neither approval covers edited children.

## Full authoring and isolated generation checks

Start with both images from above. Use the pinned independent generation
reader from the selection integration run. Set CHROMIUM to the browser path.

```sh
git show 8784ea801e94bf84149095b3eafada35af5f5181:build/dispatch-model/tests/self-generation-engines.mjs > build/generation-check.mjs
for mode in clock call
do
  flag="--$mode-scopes"
  prefix=clock
  image=stream-clock
  if [ "$mode" = call ]; then prefix=calls; image=edge-calls; fi
  node tests/compiler-service-browser.mjs "$flag" --direct
  node tests/compiler-service-browser.mjs "$flag" --bindings
  node tests/integrated-runtime.mjs "$flag"
  node tests/runtime-isolation.mjs "$flag"
  node tests/runtime-lineage.mjs build/generation-check.mjs "$flag"
  node tests/isolated-generations.mjs "$flag"
  for name in fields bindings generation isolation lineage isolated-generations
  do
    cmp "build/$prefix-$name.json" "../../docs/evidence/$prefix-$name.json"
  done
  node tests/runtime-admission.mjs "build/$image.json" "$flag"
  cmp build/runtime-admission.json "../../docs/evidence/$prefix-admission.json"
done
```

The editable image submitted 30 direct edits and all 158 forms. The fixed
clock image has 29 direct edits. Both engines regenerated 42 outputs and
nine guest targets for each image. The editable image produced successors
a28ed849 and 4509452b on both engines. The strict admission command with
`--require-acceptance` still refuses the 22 unresolved runtime groups.
The fixed clock produced 3f5a3e80 and 140ba88b on both engines. Both
default images have 638 application and 201 generic callbacks after
independent review. See [fixed](calls-admission.json) and
[editable](clock-admission.json) reports for the outstanding inventory.
