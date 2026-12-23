# Combined enrollment, drawer, interaction and worker review

The SHA-256 of the review image is
`54f2c2b8855bf6203fab0281664bbe036e4db7411da5fc532ac6cda45ca9ce2a`.
Both engines emitted identical bytes. The bundle occupies 8,158,405 bytes,
8,837 more than [enrollment](enrollment-composition.md). The remaining
space before the 8 MiB boundary is 230,202 bytes.

The build starts at the same signing reader as enrollment. It loads the
[drawer policy](drawer-policy.md), which already includes the transition
correction, then applies the namespace, v7 session, journey readback,
setup, [interaction dispatch](interaction-rules.md) and
[worker](worker-dispatch.md) models. The generated worker changes.
Keep prior enrollment evidence tied to the original image.

## Reproduce

In build/dispatch-model start with the reader-signing.json fixture in
build. Use an empty destination for each output. If enrollment.json
already exists with the reviewed digest, skip the first command.

```sh
node bootstrap/measured-operands.mjs --enrollment
node bootstrap/measured-operands.mjs --combined-enrollment
node tests/combined-enrollment.mjs
node tests/setup-adapters.mjs --combined-enrollment
node tests/readback-adapters.mjs --combined-enrollment
node tests/stream-lineage.mjs combined-enrollment
node tests/drawer-policy.mjs --combined-enrollment
node tests/browsing.mjs 8000 build/enrollment.json build/combined-enrollment.json
node tests/interaction-rules.mjs 8000 --combined-enrollment
node tests/worker-dispatch-review.mjs 4000 --image=combined-enrollment
node tests/worker-dispatch-review.mjs --image=combined-enrollment --refusals
node tests/installed-intents.mjs --combined-enrollment
node tests/personal-launch.mjs --combined-enrollment
node tests/flow-resume.mjs --combined-enrollment
node tests/stage.mjs --bundle build/combined-enrollment.json
```

## What changed

The comparison checks the whole source against the enrollment parent,
including three model changes, their compiler guards and the library
reference. Only the controller and edge host drivers changed. The worker
comparison checks every other statement outside edgeDispatch and its
three named functions. Each engine accepted 17 script chunks and 86 checks.
The 4,000-case worker run reported no findings and all 11 injected worker
faults were detected.

The interaction group now has 59 library functions and one mixed function
(previously 52 and two). The service, template and commit rules are in the
model. Template lookup and its predicate moved to selectOperationTemplate.
The test drops their previous ownership and checks the new locations.
Five more sites handle service dispatch, receipt lookup, the expression
interpreter, public key projection and graph evaluation. Fourteen digest
and location substitutions failed. The rest of the previous approvals
are unchanged. At review time this gave 686 reviewed sites and 128 open
sites, one more open than enrollment after the setup review. The model
and the surrounding interpreter are counted separately.

The first interaction test used a pre-drawer baseline and supplied an
ordinary function where the service now has a session method. The updated
comparison records both pages calling that method and compares each with
the same inputs. It ran 8,000 sessions without a difference, including 193 with a drawer session change. The separate
drawer test exercises the actual session method. Browsing likewise matched
in 8,000 sessions. Chromium exercised 163 listeners, 33 row controls, 95
omissions, 315 faults and all six launch routes including an unavailable
transition. The setup and readback tests rejected 72 and 44 altered sites
respectively.

## Follow-up review

The [independent drawer review](https://github.com/afflom/prism-console/pull/8#issuecomment-8011527568)
matched all 14 entries in [the inventory](drawer-inventory.json).
The combined build now has 700 reviewed sites and 114 open sites.
See [the stream correction](stream-session.md) for the two reviews
withdrawn on its child and the reproduction commands.

## Outstanding

The stream test preserves the six open decisions. In particular, the
subscribeSource, read, check and keep bodies still match the ones identified
in [the stream review](https://github.com/afflom/prism-console/pull/8#issuecomment-8011189154).
The [stream correction](stream-session.md) tests late replies on lock or
signer change and preservation of saved streams on failed requests.

These are isolated checks. The runtime declaration remains unchanged.
Real provider enrollment, independent installation, release evidence,
publisher acceptance and human signature remain separate steps.

## Independent assembly of the isolated successor

The controller and edge host were the only changed service rules
relative to 3eb80adf. Both installed and expanded layouts are checked.
The isolated adapter has SHA-256
`4b8e74df1ce1aee348636bca444dced68088742ebec6e7b817da1ea6c0633fe3`.
The independent assembler reads it from the designated installation
before applying the four compiler edits.

Place the #27 isolated review.test installation
`9f5fe4e917bc1ae7415590a79a3d4cae12d88faae2a6f208ed555ca0613c3c95`
in build/publisher-combined-enrollment-review.json alongside
build/combined-enrollment.json. Run
`node tests/signing-assembly.mjs --combined-enrollment`.

Both bindings and all 42 assets passed. The reconstructed kernel
hashes to `9e873e8fcedf64aa34652de0898869c7b446a7a9011800f03ff7fb92b1081dca`
and the distribution to
`44c9ce54c3800737d99f200dcd4eb1ee7e143f1c4130f32ede67e9167e50ede5`.
A changed installation, different origin, unbound replay, missing,
reversed and repeated edits were refused. These checks establish
reproducibility only. No proposal was signed or submitted.
