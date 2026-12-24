# Independent source assembly of the combined image

`verifyFormDistribution` and `verifyOriginDistribution` now accept the
[issuer transport image](issuer-pages.md) `e78f20a3` as a reviewed base. The
verifier assembles its kernel from the source rules, packages all 42 assets and
gets the installed bytes. It reads no installed kernel, compiler output or
receipt.

It does the same for the disposable installation of the
[operator run](self-generation.md) and for both operator edits on it.

| Build | Bundle | Kernel, assembled |
| --- | --- | --- |
| Combined image | `e78f20a3` | `b5f190b9` |
| The same at `bridge.test` | `c6a19fc9` | `e3cd5975` |
| With the isolated ledger adapter | `d5e40d05` | `e3cd5975` |
| First edit, `compiler.record.CompilerIdentity` | `0aab6c70` | `cc54887a` |
| Second edit, `compiler.record.KernelIdentity` | `e2e594fb` | `2cd71fc2` |

## Reproduce

Run from `build/dispatch-model`. `issuer-transport.json` comes from
`measured-operands.mjs --issuer-transport`, and the installation `d5e40d05` from
[#27](https://github.com/afflom/prism-console/pull/27) at a69d03d. The parts are
independent, so they can run side by side. Each takes under a minute.

```sh
node tests/combined-assembly.mjs --parent
node tests/combined-assembly.mjs --origin
node tests/combined-assembly.mjs --draft-1
node tests/combined-assembly.mjs --draft-2
node tests/combined-assembly.mjs --refusals
node tests/combined-assembly.mjs --base build/publisher-studio-ownership.json
```

## Interface

- `verifyOriginDistribution(base, model, modelSha256, operations, subject, changes)`
  gives a full comparison when the ledger adapter is the one in the base.
- `assembleOriginKernel(base, model, modelSha256, operations, kernelSha256, changes)`
  gives only the kernel, for an installation with its own ledger adapter. Pass
  the bytes to `pack` from `combinedOriginModels`. It is no verdict by itself.

`operations` is the whole history on `e78f20a3`, as in `combined-drafts.mjs`.

## How the earlier review still counts

The last reviewed base is `0305ecf7`, with 737 rules. The combined image has
those and one more:

| Rules | Count |
| --- | ---: |
| Unchanged | 483 |
| Same rule in fewer bytes | 247 |
| Changed on purpose | 7 |
| New: `text.present` | 1 |

The 247 use shorter local names, write a path in one piece, give a repeated
operand a name, or call `text.present` in place of its two tests.
[combined-names.json](../../build/dispatch-model/verifier/combined-names.json)
lists the names to give back. The verifier reads each rule back with that table.
The digest of all 737 rules must then be the one of `0305ecf7`, with the 7 at
their earlier digests. So a wrong table entry can't pass.

A name added for a repeated operand must stand for a value that only reads or
compares. A call to a service or an observer there is refused.

**The verifier lowers the rules as they are installed**, with the shorter forms
and the `text.present` calls. The spelling is only for reading them against the
earlier review.

The 7 changed rules are each pinned by digest:

| Rule | Where its change is described |
| --- | --- |
| `compiler.edgeHost`, `compiler.controller` | the models that the browser and worker read, in the documents of the single steps |
| `compiler.editDecision`, `compiler.workspaceCheck`, `compiler.assetDocuments` | the edits and checks of those models |
| `release.preview` | [the candidate view](compact-queue.md) |
| `compiler.intrinsicCatalog` | [named parts in the compiler's plans](compiler-parts.md) |

A pin says that these are the rules on this branch. It isn't a review of what
they do, and the publisher's approval of the interpreter change stays separate.

## Refused

- 285 altered inputs: one change in each of the 253 rules in the table, changes
  with and without a matching digest, services out of order, missing or added,
  another `text.present`, an undeclared call to it, an added name that calls a
  service, and an edit to a rule that has to be read back.
- Another kernel, another bundle, and one extra byte in the base.

`0305ecf7` and `574b3a3e` still assemble as before.

## Not covered

- The isolated ledger adapter of `d5e40d05` is an input with its own pin.
- The optional [browsing order](browsing-order.md) image isn't a reviewed base.
- An edit to one of the 253 rules in the table, or to a rule that calls
  `text.present`, is refused. The two operator edits touch neither.
- Nothing here signs or accepts a release.

### Integration with the operator reviewer

`verifyInstalledOrigin` checks the installation identity before reading
the pinned SQLite adapter. It calls `assembleOriginKernel` and compares
the resulting service additions and record layouts with the independent
operator replay. It then packages the assembled bytes and verifies the
whole distribution, served UI and adapters. The base-adapter verifier
still rejects the isolated image by itself. The ordinary Studio path
is unchanged. Both installation verification and subsequent revision
reviews now use the same adapter from the original installation.

## Shared browser and disposable installation

At #27 commit 5887ce8, run `node tests/shared-browser-fixture.mjs`
with the zstd CLI in a fresh build/dispatch-model directory. Copy
build/shared-browser.json and build/publisher-shared-browser-bound.json
to the corresponding #8 build directory. No session or ledger is needed.

```sh
node tests/combined-origin-assets.mjs --shared-browser
node tests/combined-assembly.mjs --shared-browser
```

The parent has 832 functions and 42 assets. Comparing service layouts with
e78f20a3 identified two differences. Slot 590 projects the controller and
slot 799 projects the asset documents. The verifier checks both installed
and restored rule digests against the selected parent, plus the service
order for that parent. The controller observation supplies the readback
model where present and independently tries an omission and an empty
set of shapes. Both must fail with BAD_CONTROLLER_PROJECTION.

| Assembly | Bundle SHA-256 prefix | Kernel SHA-256 prefix | Functions |
|---|---|---|---:|
| Selected parent | 51a56416 | e7c27c75 | 832 |
| HTTPS origin | 54f8874a | 1ef6c15a | 832 |
| Disposable ledger | b2414887 | 1ef6c15a | 832 |
| CompilerIdentity and width 32768 | 6070bec6 | 92cccfae | 833 |
| KernelIdentity and width 24576 added | afcd3f26 | d2897e12 | 834 |

The packaging check reproduced the installed kernel and all 42 assets
from a pinned parent and refused seven substitutions. The separate source
assembly rebuilt the kernel and distribution at each step. Its 285
alterations cover the rules, slot layouts and local names. It also tried
a wrong kernel, bundle and history. These are disposable assembly tests.
They cannot sign, stage or authorize the successor.

## Ordered browser with the editor, worker and smaller template

Build [the combined browser](combined-browser.md), then run these checks
from `build/dispatch-model` with the two historical inputs also available.

```sh
node tests/combined-assembly.mjs --combined-browser
node tests/combined-assembly.mjs --shared-browser --parent
node tests/combined-assembly.mjs --parent
```

The combined parent is 7,996,987 bytes with SHA-256
`72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800`.
Independent assembly from its models reproduced kernel
`fbef8f3377b504e197f3dbee73d3f04a6fd1c7a0bbe1f046249055c64f2e486d`,
832 functions, 81 transition cases and the distribution with all 42 assets.

Compared with 51a56416, two services changed. The controller at slot 590
checks the ordered browser and editor models. The edge host at slot 589
checks and emits the dispatch model. The comparison preserves all other
service digests and the reviewed Studio slot order. The kernel template
retains the [four data ranges](unused-data.md). The combined test runs the
285 rule, name and slot refusals, checks the scope of the two new rule
digests and rejects a wrong kernel, distribution, history, unreviewed edit
or installation. Both earlier parents still reproduce their pinned bytes.

These checks cover the exact parent. An isolated installation and its
operator edits need their own matching adapter, kernel and distribution
comparisons. No provider activity or publisher approval is implied.

### Four-edit operator draft on the isolated combined browser

Use #27 at 0b8c36e and run `node tests/shared-browser-fixture.mjs --combined-browser`
there. Copy build/combined-browser.json and build/publisher-combined-browser-bound.json
to this checkout's build directory. Then run

```sh
node tests/combined-assembly.mjs --combined-browser --parent --draft-2 --refusals
```

The installed image must have SHA-256
`433f5b29623504bf87271cf7913281c75d7112aa610333360ffa51247e1ba89f`.
The adapter is taken only from that image. The source assembler reconstructs
the kernel independently from 72effce9 and the two lineage and chunk-width
pairs. It checks each dependency layout before packaging the 42 assets.

| Four-edit result | Value |
|---|---|
| Functions | 834 |
| Kernel SHA-256 | `a3b44d5fe05c6786e39264c1f42dc4fd493db9555f81edabf30b41ce65287796` |
| Distribution SHA-256 | `df1b9a928986f343cba6f84d9603a4bdeb7a474c830158a5971143cd4a53b487` |
| Bytes | 8,005,170 |

The direct parent check still refuses edits. Both the origin kernel
and installed distribution paths reject empty, partial, reversed, truncated
and extended operation lists. The distribution path also rejects a changed
installation. This check supplies no publisher receipt.

### Four-edit signing reader successor on review.test

From #27 at 844ef56 restore reader-signing.json and
publisher-signing-review.json using the [isolated founding setup](https://github.com/afflom/prism-console/blob/844ef56/docs/evidence/browser-journeys.md#combined-signing-reader-for-founding-access).
Place those two files under build/ here. With wasm-tools 1.258.0 on PATH
run `node tests/signing-assembly.mjs` from build/dispatch-model.

The d8319ec2 profile checks the new controller and driverModule rules in
their own slots and the complete service layout order. It reconstructs
the reviewed names, then lowers the installed rules and the two lineage
record and chunk-width edits. It takes the origin from the separate model
and the exact ledger adapter from 2ba3524f. Both record bindings and all
42 assets matched. The independently expected kernel is
`12244bbecae74e6385d9702e28282fc1227144a280332a7faaa03880d304af4b`.
The packed 8,075,000 bytes have SHA-256
`1b415fc5c5b602e0fd788b7b32c0f0fbeefa3f525909c76216e3d94f9ebe5cde`.

Substituting a different installation, origin, rule slot or parent
profile fails. Both entry points reject empty, partial, reversed,
truncated and extended edit lists. A direct parent call cannot select
the signing replay. This is a narrow independent successor check. It
provides no release verdict. The earlier combined-browser draft still
assembles to df1b9a92 and refused all 285 rule and layout changes.
