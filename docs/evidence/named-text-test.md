# One name for the test “is non-empty text”

Many runtime services ask whether a value is text with at least one character. Each had its own
copy of the same two comparisons. This [step](../../build/dispatch-model/bootstrap/named-text-test.mjs)
adds one service, `text.present`, and the others use it.

| Image | SHA-256 | Bytes | Left |
|---|---|---|---|
| Before, `--progress-browser` | `70a6db96…` | 8,356,814 | 31,793 |
| After, `--text-present` | `f7b8c7a8…` | 8,309,973 | **78,634** |
| `--peer-address` | `760e202a…` | 8,358,531 | 30,076 |
| After, `--peer-text` | `2fa6b525…` | 8,311,690 | **76,917** |
| `--routed-headers` | `6af1e036…` | 8,351,656 | 36,951 |
| After, `--routed-text` | `dad17f6f…` | 8,304,815 | **83,792** |

It frees 46,841 bytes on each. The two evidence documents need about 29,100, so 47,800 to 54,700 are left for
the parts of #8 that are still open.

## What it changes

297 copies in 107 services become `{"$project":["text.present",value]}`. The value is now read
once instead of twice, so the step only takes a value that is a plain lookup: an input, a field, an
item or a cell of the state. A call or an observation stays as it is. `account.progress` keeps its
copies, because [its review](../../build/dispatch-model/verifier/progress-browser.mjs) compares the
whole rule.

The library has one more function. It is last, so no other function moves. The console and the edge
translator stay the same, byte for byte.

**One visible difference:** the operating context lists every service that can be edited. It now
lists `text.present` too, so the context has another digest. Editing that service changes the test
for all 107 at once.

## Proof

The full test ran on the first pair, `70a6db96` and `f7b8c7a8`. On `2fa6b525` and `dad17f6f` I checked less: writing
the copies out gives back the source of the image before, both engines reproduce it, and the staging and ownership
checks and the release review pass.

[Test](../../build/dispatch-model/tests/named-text-test.mjs) and [report](named-text-test.json):

- **Nothing else changed:** writing the copies out again gives back the whole source and library.
- **The new service is right:** 21 values of every type, on both engines.
- **Same answers:** each of the 107 services ran on the kernels before and after with at least 300
  inputs, built from the fields and values that it compares. Every answer and every cell of the
  state was equal, apart from the list above.
- **How far that reaches:** with a broken test in the new service, 52 of the 107 services gave
  another answer. For the others these inputs do not reach the difference, so only the first
  two points cover them. The report names them.
- **The release still works:** both engines reproduce the image and pass 86 staging checks each.
  #31's ownership checks (37 and 26, at `a945f6c5`) pass.
- **#30's journey** at `d1c7c07d` completes on both engines on a private copy (`d123c051…`): upload,
  resume, cold rebuild, 393 staged records and every refusal. One recorded text differs. The
  journey expects “Independent verification pending”, but the controller from #34 asks for
  `/reviewed-successor` first, and Node can't open a relative address. The console is the same
  before and after this step. With that text replaced, the journey's own review passes.
- **Counts are the same:** 22 open groups, 701 application and 166 generic callbacks. No review
  approval carries over to this image.
- **Not run:** Chromium, since the console is the same.

## Reproduce

From `build/dispatch-model`, after the steps up to `--progress-browser` in
[authority-sites](authority-sites.md):

```sh
node --max-old-space-size=2400 bootstrap/measured-operands.mjs --text-present
node --max-old-space-size=2400 bootstrap/measured-operands.mjs --peer-text      # on 760e202a
node --max-old-space-size=2400 bootstrap/measured-operands.mjs --routed-text    # on 6af1e036
node --max-old-space-size=2600 tests/named-text-test.mjs
```

The test runs four parts at once and needs about 8 GB. `installTextTest(source,lib,host)` also works
on a later image, so it can go last.

## Peer address comparison

Run `node --max-old-space-size=2600 tests/named-text-test.mjs --peer-text`
after generating the peer-address and peer-text builds. For a serial
run, pass `--part 0` through `--part 3` separately and redirect stdout
to four files. Then pass `--from file0,file1,file2,file3` with the
same image selection. The combiner checks each service set and order.

The [comparison](peer-text-test.json) covers 297 substitutions in 107
services from 760e202a to 2fa6b525. The two kernels returned the same
results and state on at least 300 inputs per service. The broken
predicate controls were detected in 52 services. The other 55 are
listed in the report and are a limit of the input coverage. The image
uses 8,311,690 bytes, saving 46,841 and leaving 76,917 before attachment.
The offline peer-address handoff now resolves the review POST as
described in [isolated identity](isolated-identity.md). That run used
the parent image only.

## Routed comparison

Run `node --max-old-space-size=2600 tests/named-text-test.mjs --routed-text`
after generating routed-headers and routed-text. This pair uses two
workers. For a serial run, use `--part 0`, `--part 1`, then
`--from file0,file1`. The parent combines results without compiling
the two broken variants again.

The [comparison](routed-text-test.json) covers 82,664 generated inputs
(42,367 and 40,297) across 107 services and 297 substitutions. Results
and state agreed, allowing the modeled service list and its checked
digest to change. The test reads the conversions in
`compiler.contextPlan`. It compares the content of handles even when
the numbers coincide. It also checks that phase 27 stays equal when
the objects at index 27 differ. The two deliberately broken predicates
were detected in 52 services. The report lists the other 55.

Both engines emitted `dad17f6f`, saving 46,841 bytes. There are 83,792
bytes available before evidence. The [handoff review](routed-handoff.md)
covers these two builds. The storage upgrade uses a separate build.

## Authority partition build

After building 91c8d15c, run
`node --max-old-space-size=2500 bootstrap/measured-operands.mjs --authority-text`.
Both engines emitted
d96a42f5adce09312cc5270389e938c03bc409909e652c2dd8a6a31c022d3548
with unchanged browser and worker scripts. The resulting 8,311,703
bytes leave 76,904 before attaching evidence. These size and build
checks alone do not cover service behavior or release admission.

The [authority comparison](authority-text-test.json) checked 82,664
inputs across all 107 services with matching replies and typed state.
The 297 replacements saved 46,837 bytes. Fifty-two services detected
a deliberately broken predicate. The report names the 55 that did not.
Run `node --max-old-space-size=2650 tests/named-text-test.mjs --authority-text`
for the two workers. To run serially select `--part 0` and `--part 1`,
then supply `--from file0,file1` with their outputs in that order.
