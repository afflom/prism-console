# Runtime admission remains blocked

The [contributor run](runtime-admission.json) and [publisher evaluation](runtime-publisher.json) both reject the [exact declaration](runtime-declaration.json). The publisher evaluated the candidate's two rule expressions through its stable 1.51.0 MCP endpoint. This is a live rule evaluation. It does not install the development kernel or attest to its execution on the publisher.

| Check | Native | Portable | Publisher |
|---|---|---|---|
| Rank 30, current declaration | Refused | Refused | Refused |
| Rank 30, host toolchain required | Refused | Refused | Refused |
| Rank 32, current declaration | Refused | Refused | Refused |
| Rank 32, graphical authoring disabled | Refused | Refused | Refused |
| `runtime.accepted` vector for the candidate | False | False | Candidate unavailable |

Both negative inputs isolate one fault with the other runtime assertions set to true. They are ephemeral test objects. The exact declaration retains both false flags.

## Evidence needed for closure

The child matches the reviewed host interface and has 830 generated Wasm functions with zero inherited Wasm bodies. The callback review still identifies 610 application callbacks across 24 responsibilities alongside 147 generic callbacks. All 158 declared authoring forms have menu options. Removing the record form fails verification. Menu coverage alone cannot prove that every required generation operation runs in Prism. The browser interaction fixture in #2 has different bytes from this child. Its results cannot be attributed to the combined distribution.

## Reproduce

Run the contributor build from the root, install the locked compiler dependencies and run the verifier.

```sh
node --max-old-space-size=1900 first-build.mjs
cd build/dispatch-model
npm ci --include=dev --ignore-scripts --legacy-peer-deps --no-audit --no-fund
node tests/runtime-admission.mjs
node tests/runtime-admission.mjs --require-acceptance
```

The first run compares the observation to the saved live responses. The final command must fail on this candidate. When the input bytes or rule revision change, repeat `prism_compile` with action `eval_rule`, the candidate rank's `ruleExpr` and the exact parsed runtime declaration in `context`. Preserve the publisher version and revision and repeat the counterexamples before replacing the reviewed observations.

## Integrated runtime after #4

[Integrated report](runtime-integrated.json) and [generation results](runtime-generation.json) cover 5d28454653f4c8d950093bcdeac62025e92fd8a9070776baa4c0440309dcef4b. This combines #2, #4, #19 and #29. The bootstrap compacts edge driver fragments and rejects a changed syntax tree before or after substitution of the generated sections. The compiled distribution occupies 8,358,284 bytes and permits 30,737 escaped bytes for both evidence bodies.

The [callback comparison](runtime-delta.json) accounts for all 40 groups. Across the 757 original and 802 integrated library and mixed callbacks, 725 syntax trees matched by name, origin and enclosing group, including all 147 generic callbacks. Repeated anonymous functions are counted once per occurrence. Ten application groups changed. The count of callbacks within the 24 application groups is now 655. Group membership establishes a review obligation. It does not imply each nested operation needs a separate model.

Both engines reproduced all 42 outputs byte for byte using the installed compiler. All nine built-in models compiled to matching validated guest bytes. The isolated signing comparison signed one matching proposal per engine with no ledger writes. Native and portable staging passed 86 checks each. The runtime declaration remains byte-identical and the existing live publisher rule observation still applies to those declaration bytes.

Run in build/dispatch-model after the contributor build.

```sh
node bootstrap/release-models.mjs --runtime-integration
node tests/runtime-delta.mjs
node tests/runtime-admission.mjs build/runtime-integration.json
node tests/integrated-runtime.mjs
node tests/release-models.mjs --runtime-integration
node --expose-gc tests/stage.mjs --bundle build/runtime-integration.json
```

The first integration exposed two unbound pagination buttons in the signed-in #27 diagnostic. The subsequent integration binds the page controls to the queue operation and J-10 in the SCM panel. All digests and counts above refer to this revised integration or the explicitly named original contributor child.

## Two generations and restricted rebuilds

The [lineage](runtime-lineage.json) uses #36's pinned compiler change. The integrated parent uses a 46,000-byte chunk policy. The first child changes it to 32,768. The second child requires the first change and emits 24,576. Both engines produced identical child and grandchild bytes and rejected all three invalid parent paths. This local replay does not recover the lineage from a hosted Testnet.

Reproduce from build/dispatch-model after generating the integration. The wrapper verifies the test source hash and installs disposable inputs under build.

```sh
git fetch origin pull/36/head
git show 8784ea801e94bf84149095b3eafada35af5f5181:build/dispatch-model/tests/self-generation-engines.mjs > build/generation-check.mjs
node tests/runtime-lineage.mjs build/generation-check.mjs
node tests/runtime-isolation.mjs
```

In the [restricted runs](runtime-isolation.json), the outer test passed only the pinned image over standard input and the small runtime harness as code. Each inner process had an empty environment and Node's permission model denied filesystem access, child processes, workers, native addons and WASI. Both engines refused three planted reads and a subprocess launch, then recreated all 8,358,284 bytes in memory. The harness replaces fetch with a throwing function. This measures the installed rebuild path. It does not remove the bootstrap's layout assumptions or establish that all application decisions are editable.

## Graphical compiler changes

On the same integration, Chromium previewed, saved and restored each of five cumulative edits. The sequence defined an arithmetic operator, selected its case, added a preview interface, derived a cost and required a minimum cost. Each fresh browser session restored the operations and reproduced the exact preview bytes. The [five hashes](runtime-compiler-browser.json) are for the successive edited images. This exercises those five paths with a local ledger. The separate 158-form check is static.

```sh
CHROMIUM=/usr/bin/chromium node --max-old-space-size=2100 tests/compiler-service-browser.mjs --runtime-integration --route
```

## Form submissions

[Chromium's request inventory](runtime-bindings.json) complements the static menu check. Two runs produced the same digest. For each of the 158 declared authoring forms the test selected the control, checked its preset or entered probe text, chose a record field where required, clicked Preview and matched the complete submitForm edit. It reused the unmodified graph response for the pinned image and intercepted the edit request before compilation. Probe inputs test transport and need not make a valid program. The five changes above went through actual compilation.

```sh
CHROMIUM=/usr/bin/chromium node --max-old-space-size=2100 tests/compiler-service-browser.mjs --runtime-integration --bindings
cmp build/runtime-bindings.json ../../docs/evidence/runtime-bindings.json
node tests/runtime-admission.mjs build/runtime-integration.json --require-acceptance
```

The admission check derives both completeness flags from the reviewed boundary, generation and request records. It refuses a missing control and a portable run with child-process access. The final command exits 1 while 24 application groups remain unresolved. The declaration has the same bytes as the one refused by the publisher.

## Follow-up to the callback review

The 89efdfd3 baseline and its downstream reproductions use commit
`0c720645334d145211a0eb18ab1cf4b24ee89f3b` before the Studio numeric
fix. Use a separate checkout for those historical builds. The corrected
parser produces different source, driver and bundle commitments.

This separate integration includes #20 typed Studio fields, #21 cross-OS identity and #24 intent contracts alongside #2, #4, #19 and #29. The first assembly took 8,384,835 bytes. Only 4,186 escaped bytes remained for evidence, below the minimum for even the standards rows. The second pass removes trivia between JavaScript tokens and checks the syntax trees of the complete controller and edge programs before and after recompilation. The compiler itself updates the library binding. Two builds produced the same image.

| Measurement | Result |
|---|---|
| SHA-256 | 89efdfd334f0bc5353d2978ab61ab2a458a46f1f480a168b193909e3caa92236 |
| Kernel SHA-256 | 3b0ffba848fa5321b0a7e9e257cc2f952344c3afd1243665faf87c1c262135cf |
| Distribution | 8,342,705 bytes |
| Space for both escaped documents | 46,316 bytes |
| Staging | 86 native and 86 portable checks |
| [Rebuild](expanded-generation.json) | 42 outputs and 9 compiled models matched on both engines |
| [Restricted rebuild](expanded-isolation.json) | Both reproduced every byte without filesystem or subprocess access |
| [Callback inventory](expanded-delta.json) | 683 under 24 application groups and 147 unchanged generic callbacks. 713 syntax trees matched the contributor baseline |
| [Typed Studio](expanded-studio.json) | Chromium refused the changed submission after preparation and signed the reviewed operations with a disposable key |
| [Cross-OS identity](expanded-identity.json) | 12 cases and 8 rejected record changes. The authenticated client and browser used the same fixture route |
| [Intent effects](expanded-effects.json) | Both drawer controls rejected handlers that did nothing. All 86 contracts rejected settlement as the sole effect |

The intent report counts only the two fresh observations. The other branch's observations, the five cumulative editor saves and the full journey runs belong to different images. Neither the fixture ledger nor the recomputed budget confers publisher approval.

From build/dispatch-model with the pinned #36 test extracted as above, run

```sh
export CHROMIUM=/usr/bin/chromium
node --max-old-space-size=2300 bootstrap/release-models.mjs --extended-integration
node --expose-gc tests/stage.mjs --bundle build/runtime-expanded.json
node tests/integrated-runtime.mjs --expanded
node tests/runtime-isolation.mjs --expanded
node tests/runtime-delta.mjs --expanded
node tests/studio-types-browser.mjs --expanded
node tests/cross-os-identity.mjs --bundle build/runtime-expanded.json --evidence build/expanded-identity.json
node tests/intent-effects.mjs --expanded
```

The [158 captured submissions](expanded-bindings.json) and [two-generation replay](expanded-lineage.json) were repeated on the expanded image. Both engines matched all three image digests and refused the dependent edits on the original parent. The [admission report](expanded-admission.json) still gives false for runtime.accepted. The exact capability declaration and rule revision match the existing publisher evaluation. No expanded kernel has been installed there.

```sh
CHROMIUM=/usr/bin/chromium node tests/compiler-service-browser.mjs --expanded --bindings
node tests/runtime-lineage.mjs build/generation-check.mjs --expanded
node tests/runtime-admission.mjs build/runtime-expanded.json
```

## Edge display audit

On a separate branch of the experiment from 89efdfd3…, the compiler now reads the [bootstrap labels](../../build/dispatch-model/models/edge-display.json) from the workspace runtime model. It emits the labels before the edge adapter needs them. The preview's accessible name now follows the existing editable release.preview heading. The host still owns the markup, escaping, custody and signing mechanics. This separates the labels only. It does not clear the remaining callback review or make the initial installation independent of bootstrap code.

The [rendering report](edge-display-review.json) records native and portable results on 9ecdbef0…. Both engines applied the heading change through rebuild_workspace and returned byte-identical successor images. The test substitutes only the release proposal reader. The real preview function runs against the compiled model. A heading with quotes, angle brackets and an ampersand survived as text and an accessible name, without creating an element. Missing, duplicate and dismissed proposals returned 404. HEAD returned no body. The default bootstrap page matched the original for the same inputs. Each engine passed 86 staging checks. No signing or submission took place.

```sh
node --max-old-space-size=1900 bootstrap/edge-display.mjs
node --expose-gc tests/stage.mjs --bundle build/edge-display.json
node tests/edge-display.mjs
```

## Two edits with workstation access denied

The [expanded build](expanded-isolated-generations.json) and [running publisher build](publisher-view-isolated-generations.json) each ran in separate native and portable processes with an empty environment and working directory set to the filesystem root. The outer test supplied the transport harness, pinned distribution and two edit requests. Node denied filesystem reads and writes, subprocesses, workers, native addons and WASI. The harness refused external fetches and counted attempts. Neither engine attempted one.

Each parent refused all three attempts to apply the dependent edits early. After the first change, the child ran its own compiler to generate the second successor. Each generation exercised chunk planning and execution on 46,010 UTF-8 bytes. The workspace default moved from 46,000 to 32,768 to 24,576 bytes. The other asset and explicit limits followed the previously reviewed policy. Both engines agreed on all three distributions per build. The expanded run matched #36's separate engine test, including the refusal codes and all 24 width observations.

The expanded admission test rejects a reported fetch attempt or a copied first-generation digest in the second generation. The test uses prepared edit requests. It does not prove graphical coverage, publisher installation or independent review of application callbacks.

Use the expanded image from the earlier recipe and the [running publisher build](https://github.com/afflom/prism-console/blob/b5efc8c/docs/evidence/publisher-bridge.md#running-publisher-and-cold-recovery) as build/publisher-combined-view.json. Run from build/dispatch-model with Node 24.

```sh
node tests/isolated-generations.mjs
node tests/isolated-generations.mjs --publisher-view
node tests/runtime-admission.mjs build/runtime-expanded.json
```

## Account drawer and settings

Starting with [#35's running publisher](https://github.com/afflom/prism-console/blob/b5efc8c/docs/evidence/publisher-bridge.md#running-publisher-and-cold-recovery), the [account display model](../../build/dispatch-model/models/account-display.json) now supplies the four role labels, avatar targets, switches, theme and presence choices, contrast and motion indicators and text size control. The adapter still reads session state and applies the model to the DOM. These labels confer no authority. This experiment adds no graphical editor for the display model.

The [Chromium comparison](account-display-review.json) ran six emitted declarations against each generated document with synthetic state. All 31 elements matched across 48 cases, including locked, unissued and issued sessions. A markup-like label change affected only the intended button and appeared as literal text. The application callback count dropped from 685 to 684 with all 24 groups still open. The generic count remained 147. These observations apply to the separate 4d739dc4 build. This was a rendering test, with no provider calls, enrollment or publisher writes.

An initial generation joined the loop keyword to its expression. The existing frame checks passed that malformed script. Stage now parses the manager, edge and worker modules and includes the malformed loop as a negative control. Both engines passed the 86 frame, statement and model checks on the corrected image and its parent. The protocol and record checks used here include #35 at b5efc8c.

With build/publisher-combined-view.json from the preceding recipe, run

```sh
node --max-old-space-size=2100 bootstrap/account-display.mjs
node --expose-gc tests/stage.mjs --bundle build/publisher-combined-view.json
node --expose-gc tests/stage.mjs --bundle build/account-display.json
CHROMIUM=/usr/bin/chromium node tests/account-display.mjs
```

## Editing account notification labels

The [account editor extension](../../build/dispatch-model/bootstrap/account-labels.mjs) builds on 4d739dc4. It gives each of the four switches a fixed text operation in the graphical editor, MCP schema and edit decision model. The model maps each operation to a specific display key. Callers cannot choose a property path. The labels affect button text only. Roles, account authority and notification preferences remain unchanged.

The [offline comparison](account-labels-review.json) covers four individual Chromium previews and one combined MCP rebuild on each engine. Both produced the same bytes. The full source differed only at the four labels and the emitted UI included the independently recomputed model digest. Both engines refused empty text, markup, 98 bytes of UTF-8, an injected roles control and an unknown role-label operation. The editor image and edited child each passed 86 stage checks per engine. Across 48 synthetic states the unedited rendering matched the previous image. After editing, only the four intended buttons changed among 31 observed elements.

This separate development image does not update the shared publisher build or establish runtime acceptance. The remaining application callbacks and publisher verdict are still open. After building account-display.json as above, run the following from build/dispatch-model. The testnet-console flag selects the longer browser timeout.

```sh
node --max-old-space-size=2100 bootstrap/account-labels.mjs
node --expose-gc tests/stage.mjs --bundle build/account-labels.json
node --expose-gc --max-old-space-size=2400 tests/account-labels.mjs
node --expose-gc --max-old-space-size=2400 tests/account-labels.mjs --portable
node --expose-gc tests/stage.mjs --bundle build/account-labels-native.json
CHROMIUM=/usr/bin/chromium node --expose-gc --max-old-space-size=2400 tests/account-labels.mjs --browser --testnet-console
CHROMIUM=/usr/bin/chromium node tests/account-display.mjs --labels
```

## Surface emission and flow execution

The [label comparison](account-labels-review.json) now retains callback counts for 4d739dc4, 7a3b3c29 and 539b92d5. All three have 684 application callbacks and 147 generic callbacks. **No responsibility closed.**

The next [development image](surface-client-review.json) starts from 7a3b3c29. Its [surface client model](../../build/dispatch-model/models/surface-client.json) supplies the five public operations' receipt checks, request order, GraphQL queries, input paths, output selection and default media type. The [adapter](../../build/dispatch-model/src/surface-client.js) exposes the browser interfaces and interprets those steps. The former client always supplied four credits when creating a flow without an explicit override. The new client omits that variable on the wire so the installed kernel applies its flow policy. The advance call also passes the preceding flow state when supplied as its third argument.

On the running 43806878 development image a contributor can open the graphical flow policy editor, change initial credits from four to two and preview the operation. The MCP test applied that same operation through rebuild_workspace and generated a9045713 on both engines with identical bytes. The contributor needed no workstation changes for this edit. An explicit one-credit override remained effective. Chromium advanced the returned checkpoint and observed four dispatched steps before the edit and two afterward. Both clients refused a missing origin, emission tag or source identifier and refused changed content through GraphQL seal verification. Zero credits were rejected by both compilers. The editor and edited image passed 86 stage checks per engine.

Installing the new plan and interpreter still requires the workstation bootstrap. Adding new queries or changing receipt policy is outside the existing graphical controls. The comparison test detects changes against the review inputs and is not an admission gate. Two changed adapters and five changed plans were rejected for each build. Independent review of the remaining bindings and interpreter is pending. All eight functions in this group remain attributed to the application, up from five with the previous implementation. Both images have 687 application callbacks, 147 generic callbacks and 24 open responsibilities. No rank or publisher verdict changed.

With the label image available, run from build/dispatch-model

```sh
node --max-old-space-size=2100 bootstrap/surface-client.mjs
node --max-old-space-size=2300 tests/surface-client.mjs
node --max-old-space-size=2300 tests/surface-client.mjs --portable
node --expose-gc tests/stage.mjs --bundle build/surface-client.json
node --expose-gc tests/stage.mjs --bundle build/surface-native.json
node tests/surface-client-controls.mjs
CHROMIUM=/usr/bin/chromium node --max-old-space-size=2400 tests/surface-client.mjs --browser --testnet-console
```

### Strict emission seal and browser operation trace

The [earlier image](https://github.com/afflom/prism-console/blob/fb3af7e/docs/evidence/surface-client-review.json) accepted a truthy value in the verified field. The corrected model requires boolean true. On both 43806878 and a9045713 Chromium rendered the valid surface and refused seven injected responses for that same surface. The verified field was false, the string "false", 1, an object, null or missing, or the whole verification response was null. The altered body check also passed. These responses were injected in the local browser route only.

The [trace](surface-client-trace.json) covers the five public bindings and three interpreter helpers on each image. All eight read the surfaceClient plan directly or through the interpreter. The ten branch expressions occur in the helpers. Removing the plan from the trace inputs failed review. These are still eight application functions pending independent attribution. The shared publisher image and #30's integration base are unchanged.

## Generated surface bindings and graphical format selection

The [binding inventory](bindings-inventory.json) compares 43806878, development editor 31568950 and edited child b6c8f561. The compiler projects the five public browser exports from [plan and parameter bindings](../../build/dispatch-model/models/surface-bindings.json). Only fixed public identifiers enter the JavaScript template. The compiler quotes model data as JSON. The bootstrap first derives the kernel and uses that new kernel to project the controller. The intermediate controller from the previous compiler cannot interpret the new marker and is never served.

The [independent reconstruction](../../build/dispatch-model/verifier/surface-bindings.mjs) checks every model slot, projection branch and emitted export. Substituting a literal copy of today's exports, removing or reordering bindings, repeating or omitting a projection, and inserting a fixed credit override failed review on both images. The five exports are now model-derived. Following [independent review](https://github.com/afflom/prism-console/pull/8#issuecomment-7970169510), the verifier checks the syntax trees of the three generic helpers. Changes that force a credit limit or bypass a seal fail review. The revised count is 679 application callbacks, 150 generic callbacks and 23 open responsibilities. Neither rank was marked accepted.

In the running editor, select **Default surface format** and preview `image/svg+xml`. The compiler also accepts `text/html; charset=utf-8` and `text/markdown; charset=utf-8`. [Chromium and MCP results](bindings-client-review.json) show HTML with four credits before editing and SVG with two credits after applying the format and flow policy edits. Native and portable compilers produced identical bytes. Both rejected unsupported JSON and JavaScript formats, a control override and markup. Both images passed all 86 stage checks per engine. The bootstrap is still needed to add a public operation or change the set of permitted formats. The editor cannot weaken receipt checks.

The compiler shares three repeated reader lookups to stay within the existing projection limits. The original and new native compilers accepted the four reader maxima and returned matching errors for 13 invalid settings and values. The new editor occupies 8,369,463 bytes, leaving 19,145 bytes before integrating other changes. This image is separate from the requested publisher Testnet.

With build/surface-client.json from the preceding recipe, run

```sh
node --max-old-space-size=2200 bootstrap/surface-bindings.mjs
node --max-old-space-size=2300 tests/surface-client.mjs --bindings
node --max-old-space-size=2300 tests/surface-client.mjs --bindings --portable
node --expose-gc tests/stage.mjs --bundle build/surface-bindings.json
node --expose-gc tests/stage.mjs --bundle build/bindings-native.json
node tests/surface-bindings-review.mjs
node --max-old-space-size=2100 tests/surface-readers.mjs
CHROMIUM=/usr/bin/chromium node --max-old-space-size=2400 tests/surface-client.mjs --bindings --browser --testnet-console
```

## Combining the editor with #45

The unmodified staging generator exceeded the workspace limit on 31568950. Shortening 624 local names in 187 services saved 19,145 bytes. The [compactor](../../build/dispatch-model/bootstrap/compact-locals.mjs) checks that reversing the substitutions restores the original JSON. The kernel stayed identical. Both the compact editor (49033c87) and the [integrated image](runtime-staging-inventory.json) (112e7942, 8,379,802 bytes) rebuilt byte for byte from a cold start and passed 86 stage checks each on each engine.

Both engines passed the resumable write checks and 13 staging cases on isolated ledgers. The full 398-entry inventory exceeds the release submission limit. The receiver rejects it before operation validation. The smaller control reaches operation validation, rejects the empty operation without writing and reaches ready_to_sign with valid operations. Neither test promotes the candidate. The integrated image leaves 8,806 bytes and does not replace the #35 installation request.

```sh
node tests/compact-locals.mjs
node --max-old-space-size=2300 bootstrap/compact-integration.mjs
node --max-old-space-size=2300 bootstrap/staging-inventory.mjs --bundle build/compact-integration.json --out build/integration-45.json
for image in build/compact-integration.json build/integration-45.json
do
  node --expose-gc tests/stage.mjs --bundle "$image"
  node --max-old-space-size=2400 tests/compact-rebuild.mjs "$image"
  node --max-old-space-size=2400 tests/compact-rebuild.mjs "$image" --portable
done
node --max-old-space-size=2500 tests/staging-inventory.mjs --bundle build/integration-45.json --evidence build/integration-45-review.json
node --max-old-space-size=2200 tests/surface-bindings-review.mjs --integrated
```

## Private draft signing policy

Starting with 49033c87, the [compiler change](../../build/dispatch-model/bootstrap/draft-signing.mjs) makes the signing request operation, destination and size limit explicit in the [source model](../../build/dispatch-model/models/draft-signing.json). Only the frame limit is editable. In the workspace editor select **Maximum signed draft frame** and enter 65536. Chromium 156.0.8078.79 previewed that integer edit. The compiler permits whole numbers from 65536 through 98304 inclusive. The ledger destination, operation and signing algorithm remain fixed. The model names the existing logical destination. It does not provision the isolated service or change the requested #35 image.

[The local review](draft-signing-review.json) checked a maximum-size signature on both 66341217 and the edited 87fc017c. It rejected five invalid requests, four invalid destinations or bodies and nine altered projections per image. Native and portable compilers emitted the same edited bytes. Each image passed 86 stage checks on each engine. The original and updated native compilers agreed on six prior valid edits and 16 invalid cases. The adapter inventory recognizes the generated entry point. After [independent review](https://github.com/afflom/prism-console/pull/8#issuecomment-7971101171), the two inventories check the exact frame helper and decoder hashes. Altering the bound, decoder or destination guard in both the library and emitted module failed review. These two helpers reduced the initial application count to 677 before the site review below. Neither runtime nor graphical authoring is marked complete.

```sh
node --max-old-space-size=2400 bootstrap/draft-signing.mjs
node --max-old-space-size=2400 tests/draft-signing.mjs
node --max-old-space-size=2400 tests/draft-signing.mjs --portable
CHROMIUM=/usr/bin/chromium node --max-old-space-size=2400 tests/draft-signing-browser.mjs --testnet-console
node --max-old-space-size=2200 tests/draft-signing-review.mjs
node --max-old-space-size=2100 tests/surface-readers.mjs --signing
node --expose-gc tests/stage.mjs --bundle build/draft-signing.json
node --expose-gc tests/stage.mjs --bundle build/draft-signing-native.json
```

### Reviewed browser primitives

Run `node tests/host-candidates.mjs` after building the staging integration below. The [candidate list](host-candidates.json) gives the exact callback source and SHA-256 for nine distinct bodies at fourteen sites. Both inventories locate the same bodies in the editor, its child and the staging integration. The test changes one recorded digest at a time in each inventory to ensure every occurrence is required.

The two consent screens each include a base64url encoder and a request-to-Promise adapter with three nested callbacks. The generated consent dialog also serializes UTF-8 JSON and signs a supplied message using a supplied key. Two display helpers escape HTML. The request helper retains numeric zero while the bootstrap helper displays an empty string for zero. The test preserves this distinction. Neither escape helper is a general URL or script sanitizer.

These checks cover primitive behavior with disposable data. They leave the caller's key choice, authorization, payload, redirection, error handling and rendering decisions open. After [independent review](https://github.com/afflom/prism-console/pull/8#issuecomment-7971404404), both inventories [check each occurrence](../../build/dispatch-model/verifier/host-sites.mjs) within the named top-level function. They reject changes to the request adapter, signer, either escaper or the enclosing consent function even when the library and emitted script agree. The raw inventory keeps the original callback groups. Decision totals now count 166 generic and 663 application callbacks. All 22 application responsibilities remain open.

### Signing editor with release inventory checks

Applying the #45 transform after the signing change produced a764bfeb, 8,382,743 bytes with 5,865 bytes remaining. Both cold engines reproduced it and passed 86 independent checks each. The [disconnected submission rehearsal](signing-inventory-review.json) passed 13 cases and resumable upload on each engine. The 399-row full inventory still exceeded the submission limit. The small control rejected an invalid operation and reached ready_to_sign with valid operations. No activation occurred.

```sh
node --max-old-space-size=2400 bootstrap/staging-inventory.mjs --bundle build/draft-signing.json --out build/signing-inventory.json
node --expose-gc tests/stage.mjs --bundle build/signing-inventory.json
node --max-old-space-size=2500 tests/staging-inventory.mjs --bundle build/signing-inventory.json --evidence build/signing-inventory-review.json
node tests/host-candidates.mjs
for engine in native portable
do
  node --max-old-space-size=2400 tests/compact-rebuild.mjs build/signing-inventory.json --$engine
  node --max-old-space-size=2400 tests/draft-signing.mjs --inventory --$engine
done
cmp build/signing-inventory-native.json build/signing-inventory-portable.json
node --expose-gc tests/stage.mjs --bundle build/signing-inventory-native.json
```

With release inventory enforcement in place, both compilers generated the identical 8,379,568-byte child `865033603c2e45112ee2b5f27f8447b49dc34265fdceb1bb88c768aebefb9a2a` for the 65,536-byte signing limit. Both accepted the two valid controls and refused the nine invalid edits. The child passed 86 independent checks on each engine.

### Account observation and evidence capacity

On the account-observation composition, compact local names in two steps.
First shorten unambiguous projection references in 198 services, retaining
the standards and excluded service layouts. Then rename 422 controller
locals in 120 functions. Check the reconstructed projections and controller
AST against the originals, including scope and inference counterexamples.
The two steps save 13,034 and 18,310 bytes. The resulting 8,353,822-byte
bundle is `5d1019552d35a57dc3b151bb8d0c7bbc401e95be55987f5cea74c713eeae4f7d`.
The two pending evidence bodies can use 35,199 escaped bytes together.
The 5,664-byte margin uses the historical size estimate only.

Start with draft-signing.json from 165c9ef. Use absolute dispatch-model
directories for ADMISSION (this checkout) and JOURNEYS (#27 at 8f641c0).
Run from ADMISSION with CHROMIUM set to the installed Chromium executable.

```sh
(cd "$JOURNEYS" && node --max-old-space-size=2400 bootstrap/account-observation.mjs "$ADMISSION/build/draft-signing.json")
node --max-old-space-size=2400 bootstrap/staging-inventory.mjs --bundle "$JOURNEYS/build/account-observation.json" --out build/account-inventory.json
node --max-old-space-size=2400 bootstrap/compact-scopes.mjs
node tests/compact-scopes.mjs
node --max-old-space-size=2400 bootstrap/compact-browser.mjs
node tests/compact-browser.mjs
node --expose-gc tests/stage.mjs --bundle build/compact-browser.json
node --max-old-space-size=2500 tests/staging-inventory.mjs --bundle build/compact-browser.json --evidence build/scopes-inventory-review.json
(cd "$JOURNEYS" && node tests/account-readback.mjs "$ADMISSION/build/compact-browser.json" "$ADMISSION/build/scopes-account.json")
node --max-old-space-size=2350 tests/compiler-service-browser.mjs --scopes --bindings
node --max-old-space-size=2350 tests/compiler-service-browser.mjs --scopes --direct
node --max-old-space-size=2350 tests/integrated-runtime.mjs --scopes
node tests/runtime-isolation.mjs --scopes
git show 8784ea801e94bf84149095b3eafada35af5f5181:build/dispatch-model/tests/self-generation-engines.mjs > build/generation-check.mjs
node tests/runtime-lineage.mjs build/generation-check.mjs --scopes
node tests/isolated-generations.mjs --scopes
node tests/runtime-admission.mjs build/compact-browser.json
```

The last command reads the checked-in scopes reports. Compare regenerated
reports before evaluating admission. Both engines passed 86 staging checks.
Chromium submitted 158 bindings and 25 direct edits. Generation and isolation
passed. The runtime declaration hash remains
`a6ba195aa2850eeb71aefb48fb12582520097d7dba3aad0e6f6843ca5a781672`.
The updated inventory lists 647 callbacks in 22 open model groups and 182 generic callbacks.
The publisher still refuses runtime.accepted. No release acceptance is claimed.

### Inventory regression after bounded head reads

Install #48 at 32903eb using the reproduction in head-coverage.md there.
With COVERAGE set to that checkout's absolute build/dispatch-model path,
run this command in the #8 checkout.

```sh
node --max-old-space-size=2500 tests/staging-inventory.mjs --bundle "$COVERAGE/build/head-coverage.json" --evidence build/head-inventory-review.json
```

On 5b42b15d the [inventory regression](head-inventory-review.json) passed
all 13 cases and resumable upload on both engines. This test changes the
interface and evidence in a disposable candidate, resulting in 398 records
including 221 bundle chunks. The full inline inventory still hits the
payload limit. Only the smaller complete control reaches the queue.

### Space for the compact inventory service

The optional edge pass renames 211 locals in 48 complete functions within
static driver segments. Host imports, generated signing and issuer bindings
and the four independently reviewed helper owners remain unchanged.
The AST comparison and reverse check recover the original program. The
[decision counts](scopes-edge.json) remain unchanged. This pass recovers
9,268 bytes across the driver and emitted translator. On 96fe351c the two
evidence bodies have 44,467 escaped bytes available. Both engines rebuilt
all 42 outputs and compiled nine guests. Both also reproduced the bundle
without access to the checkout or child processes.

From the 5d101955 build above, run

```sh
node --max-old-space-size=2400 bootstrap/compact-edge-scopes.mjs
node tests/compact-browser.mjs --edge
node --expose-gc tests/stage.mjs --bundle build/compact-edge.json
node --max-old-space-size=2400 tests/integrated-runtime.mjs --edge-scopes
node --max-old-space-size=2300 tests/runtime-isolation.mjs --edge-scopes
```

For [combined coverage](edge-scopes-coverage.json), from #48 at 32903eb
with ADMISSION as above and SLOT pointing to #35's f200541f package, run

```sh
node --max-old-space-size=2400 bootstrap/head-coverage.mjs --bundle "$ADMISSION/build/compact-edge.json" --out build/edge-coverage.json
node --expose-gc tests/stage.mjs --bundle build/edge-coverage.json
node --max-old-space-size=2300 tests/head-coverage.mjs "$SLOT" build/edge-coverage.json
```

Both engines passed 86 checks on each image. On the combined 9b244e6c
build, 220 signed chunks passed in four batches with seven refusals per
engine. The 8,347,463-byte combined build leaves 41,558 escaped bytes for
both evidence bodies. The 12,023-byte planning margin still has to absorb
the compact submission service and any changes to the evidence. These
results do not establish hosted runtime acceptance or a stable release.

### Evidence capacity with compact submission and queue readback

Apply the one-letter local-name pass last. The [reverse audit](short-review.json)
restores all 1,415 changed names in 292 services and compares the complete
workspace and runtime library with their originals. The kernel bytes are
identical. All 11 exclusions and 86 staging checks per engine passed.

Set ADMISSION and COVERAGE to the absolute build/dispatch-model directories
for this checkout and #48 at 4e84543 respectively. Start with compact-edge.json
from above. Execute from ADMISSION.

```sh
(cd "$COVERAGE" && node --max-old-space-size=2400 bootstrap/head-coverage.mjs --bundle "$ADMISSION/build/compact-edge.json" --out build/edge-coverage.json)
(cd "$COVERAGE" && node --max-old-space-size=2450 bootstrap/compact-inventory.mjs --bundle build/edge-coverage.json --out build/service-edge.json)
cp "$COVERAGE/build/service-edge.json" build/
node --max-old-space-size=2450 bootstrap/compact-scopes.mjs --short
node tests/compact-scopes.mjs --short
node --expose-gc tests/stage.mjs --bundle build/short-scopes.json
```

The pass saves 7,643 bytes. Image 317617da has 32,920 escaped bytes available
for both replacement evidence bodies, or 3,385 above the historical estimate.
The declaration and publisher checks remain open. Reports on other images
cannot serve as evidence for these bytes.

The [317617da queue regression](short-queue.json) passed all 13 cases and
resumption on both engines. With the same b01e5cd9 candidate used in #48,
the reconstructed 398-record inventory digest was db090e47 on each engine.
The compact proposal reached ready_to_sign with one write. The active
revision stayed unchanged. The complete inline submission remained too
large. These tests use synthetic evidence and disposable keys.

Use the 4e84543 checkout of #48 with build/head-coverage.json from its
head-coverage.md. From COVERAGE, with REVIEW set to the absolute path of
verifier/stable-release.mjs from #38 at 9037e80, run

```sh
node --max-old-space-size=2950 tests/staging-inventory.mjs --bundle "$ADMISSION/build/short-scopes.json" --compact-review "$REVIEW" --evidence "$ADMISSION/build/short-queue.json"
```

### Integrated 831-function runtime

From the 317617da build above, run the following in build/dispatch-model.
The short-scopes option pins the distribution and checks that its final
projection is admission.inventory. Earlier 830-function images retain
their separate checks and reports.

```sh
node --max-old-space-size=2350 tests/compiler-service-browser.mjs --short-scopes --bindings
node --max-old-space-size=2350 tests/compiler-service-browser.mjs --short-scopes --direct
node --max-old-space-size=2350 tests/integrated-runtime.mjs --short-scopes
node tests/runtime-isolation.mjs --short-scopes
git show 8784ea801e94bf84149095b3eafada35af5f5181:build/dispatch-model/tests/self-generation-engines.mjs > build/generation-check.mjs
node tests/runtime-lineage.mjs build/generation-check.mjs --short-scopes
node tests/isolated-generations.mjs --short-scopes
node tests/runtime-admission.mjs build/short-scopes.json --short-scopes
node tests/runtime-admission.mjs build/short-scopes.json --short-scopes --require-acceptance
```

The last two commands read the committed short-* reports. Compare the first
six outputs in build/ with docs/evidence/ before relying on the result.
Chromium sent [158 forms](short-bindings.json) and [25 direct edits](short-fields.json).
The test checks every request against the current source and compares a
copy with only expectedSource replaced to the earlier request digest.
This tests the edit request boundary before compilation.

Both engines reproduced [42 outputs and nine targets](short-generation.json)
and regenerated the image [with source access denied](short-isolation.json).
[Lineage](short-lineage.json) and [restricted generation](short-isolated-generations.json)
agree on 317617da, 0ca22952 and 9cd372b1, including the three stale or
invalid edit refusals. The [admission run](short-admission.json) found
831 generated functions, zero inherited Wasm bodies and 647 application
callbacks in 22 groups. The exact declaration and rule revision still
match the saved publisher refusals. The final command fails with
`Unresolved runtime inventory` as expected.

### Additional reviewed primitives

Run `node tests/primitive-review.mjs` with the compact-browser and
short-scopes images above. The [site inventory](primitive-review.json)
identifies eight browser and three edge occurrences. Each check binds the
function text, name, group and enclosing declaration. The edge sites are
also matched against the independent edge inventory. Changed digests and
out-of-scope locations fail.

The isolated helper checks use supplied hash and encoding primitives
on empty, Unicode, markup and long inputs. The HTML helper escapes text
only. Caller policy, content selection, authorization and output handling
remain application decisions. The [independent review](https://github.com/afflom/prism-console/pull/8#issuecomment-7973638393)
approved only these 11 occurrences. Both inventories match the complete
browser and edge module pair before checking the callback hash, declaration
and owner. This also pins the surrounding bindings used by each helper.
Changing either module leaves all 11 in the application inventory. Changing
the recorded location or digest fails the site check.

On 5d101955 and 317617da the eleven approvals reduced the counts to 652 application and
177 generic, with 829 total unchanged. The earlier 663 and 166 counts in
historical signing reports remain correct for those other images.

### Typed Studio fields on the integrated runtime

```sh
node tests/studio-primitives.mjs
CHROMIUM=/usr/bin/chromium node tests/studio-types-browser.mjs --short-scopes
```

The [five field helpers](studio-primitives.json) come from the same
renderStudioFields declaration on 5d101955 and 317617da. Only the pinned
fragment runs in an isolated JavaScript context, with the field policy
from the installed UI model. It accepted ten conversions and refused 22
per image. The traversal preserved numeric array positions, empty lists
and objects, and omitted blocked names. Adding one more blocked name
removed just that leaf. The parser checks types at retained JSON paths.
It does not enforce required properties or operation-specific types.

The [Chromium run](short-studio.json) on 317617da exercised the complete
page with a disposable key and simulated ledger. The kernel refused a
wrong field type. Editing after preparation produced no submission.
The final signed operations matched the displayed list plus the Testnet
signal. No publisher request was made. Operation choice, schema rules,
label construction, submission and signing remain separate from the five
helpers. The five original occurrences were subsequently reviewed.

### Studio numeric checks and graphical path style

[Review of the five JSON helpers](https://github.com/afflom/prism-console/pull/8#issuecomment-7973827382)
applies to the exact 690464f9 controller with the two reviewed edge
modules. Application callbacks now total 647 and generic callbacks 182.
The 22 groups remain open. The [refreshed parser review](https://github.com/afflom/prism-console/pull/8#issuecomment-7973992593)
separately approved those five sites on the exact 1503394a controller
of f26824e3. The earlier eleven approvals remain scoped to their original
module pairs.

An overflowing exponent in a nested value previously became infinity and
then null during serialization. The parser now walks the parsed containers
and rejects a non-finite number before committing any edit. This is in
the source installer and the separate Studio development build. Earlier
pinned images retain their original code.

Run in build/dispatch-model with the short-scopes image and contributor seed.

```sh
export CHROMIUM=/usr/bin/chromium
node --expose-gc --max-old-space-size=2100 tests/studio-types.mjs
node tests/studio-types-browser.mjs
node tests/studio-types-mutations.mjs
node --max-old-space-size=2400 bootstrap/studio-paths.mjs
node tests/studio-primitives.mjs
node --max-old-space-size=2450 tests/studio-paths.mjs --browser
node --max-old-space-size=2450 tests/studio-paths.mjs
node --max-old-space-size=2450 tests/studio-paths.mjs --portable
cmp build/studio-paths-native.json build/studio-paths-portable.json
node tests/studio-types-browser.mjs --full-paths
node --expose-gc tests/stage.mjs --bundle build/studio-paths-native.json
```

The source rebuild 6b55ba69 passed 114 checks and Chromium. All 20
mutations failed, including removal of the nested numeric guard.
The [graphical edit](studio-paths-browser.json) selects full paths in
the installed f26824e3 development editor. Its compiler shares repeated
control-label and transition predicates to stay within the expression
limit. The style can be compact or full. Invalid text, an unrelated
control and an unknown operation failed. The accepted edit changes only
the style in the workspace source. The generated controller differs only
in the UI model commitment. The kernel stays identical.

The [child journey](studio-paths-journey.json) shows full payload paths
and the same operation edit as the original. Empty object and array edits
refused nested overflows without changing the list, then accepted finite
numbers. The child passed 86 staging checks per engine. The editor has
31,163 escaped bytes available for both evidence documents and the child
31,172. These experiments use a local fixture and disposable credentials.

Native and portable emitted the same 8,357,849-byte child
`daddd6bdceb5de91383c73feb0f909fdce777194e41f024821f8f92ebfdc2dcd`.

### Rebuilding the expanded runtime with the numeric fix

Use a clean checkout with the contributor seed and dependencies. The
command below writes runtime-expanded.json. Keep 89efdfd3 in its historical
checkout for the older installation tests.

```sh
node --max-old-space-size=2300 bootstrap/release-models.mjs --extended-integration
cp build/runtime-expanded.json build/guarded-expanded.json
node --expose-gc tests/stage.mjs --bundle build/guarded-expanded.json
CHROMIUM=/usr/bin/chromium node tests/studio-types-browser.mjs --guarded-expanded
```

The packed 9d3405e8 image occupies 8,343,217 bytes and has 45,804 escaped
bytes available for the two evidence documents. Both engines passed all
86 staging checks. The [Chromium run](guarded-expanded-studio.json)
refused both nested overflows, accepted finite replacements, preserved
the edited batch through signing and recorded no page errors. This
earlier integration excludes the later inventory and publisher work.
It cannot replace the operator package.

### Studio and provider ownership

From the service-edge.json build above, use #35
[e068876](https://github.com/afflom/prism-console/blob/e068876/docs/evidence/publisher-bridge.md)
as BRIDGE (absolute build/dispatch-model path). Keep the original
studio-paths.json from the prior experiment for the negative control.

```sh
node --max-old-space-size=2350 bootstrap/studio-paths.mjs --ownership
node --max-old-space-size=2350 tests/studio-paths.mjs --ownership
node --max-old-space-size=2350 tests/studio-paths.mjs --ownership --portable
CHROMIUM=/usr/bin/chromium node tests/studio-paths.mjs --ownership --browser
cmp build/studio-owned-{native,portable}.json
node --expose-gc tests/stage.mjs --bundle build/studio-owned.json
node --expose-gc tests/stage.mjs --bundle build/studio-owned-native.json
export ADMISSION="$PWD"
(cd "$BRIDGE" && node --max-old-space-size=2350 bootstrap/testnet-ledger.mjs --studio "$ADMISSION/build/studio-paths.json")
(cd "$BRIDGE" && node --max-old-space-size=2350 bootstrap/testnet-ledger.mjs --studio-owned "$ADMISSION/build/studio-owned.json")
node --max-old-space-size=2350 bootstrap/provider-ownership.mjs --bundle "$BRIDGE/build/publisher-studio.json" --out build/ownership-studio.json
cmp build/ownership-studio.json "$BRIDGE/build/publisher-studio-owned.json"
node --max-old-space-size=2350 tests/provider-link-ownership.mjs --studio-private "$BRIDGE"
```

The ownership transform keeps the second response.accounts binding intact.
Its references survive compaction even when the binding is already named
a. Installing ownership before the final compaction and adding the private
translator last gives exactly the same 8,373,641 bytes (6fc8df34) as applying
ownership to the private 433e8309 control.

[Private SQLite and mock tokeninfo](studio-private-ownership.json) reproduced
duplicate ownership on 433e8309 on both engines. Each fixed engine refused
the conflict with zero writes, preserved the original login, allowed a new
owner after unlinking and refused a partial update in the multi-provider loop.
The original #12 fixture still built b2e7824c and passed on both engines.
These isolated runs do not authorize real account use or replace operator pins.

[Chromium](studio-owned-browser.json) edited the 8,367,301-byte Studio
editor 784e60c9. The full-path child 3418f76c uses 8,367,292 bytes.
Both images passed all 86 staging checks per engine. Evidence space and
independent runtime admission remain open.

### Handoff review with the compact queue, ownership and Studio

Use the original draft-signing.json (66341217) and JOURNEYS at 8f641c0
as above. The release review transform comes from 3549b38b. The local
account observation transform runs before the review marker moves the
controller entries. The review and Studio models share a compiler budget.
Two sets of literal operation comparisons become membership lookups,
retaining the existing reader and label checks. No expression limits change.

```sh
export ADMISSION="$PWD"
(cd "$JOURNEYS" && node --max-old-space-size=2400 bootstrap/account-observation.mjs "$ADMISSION/build/draft-signing.json")
node --max-old-space-size=3100 bootstrap/studio-review.mjs "$JOURNEYS/build/account-observation.json"
node --max-old-space-size=2500 bootstrap/compact-scopes.mjs --lexical
node tests/compact-scopes.mjs --lexical
node --expose-gc tests/stage.mjs --bundle build/lexical.json
```

The installed compiler regenerates each new kernel before use. The final
projection and its rebuild both gave f123d41c, 8,367,055 bytes. Ordinary
browser name compaction would change the 53 helper digests. The build
keeps those helpers unchanged and checks them against the existing pins.
The compiler.handoff finish binding is also kept for independent review.

The last pass allows a single local binding to share its spelling with
literal fields. It counts every $input separately and requires every
reference to resolve within the scope of that declaration. It excludes
ambiguous reads, input names, dotted references and shadowing. Newly
assigned names must be absent even from keys and literal data. The
[reversal test](lexical-review.json) restored the entire source and
library from 433 replacements in 161 services. The Wasm, other executable
assets and callback decisions stayed identical. The older 317617da audit
still passed. Both engines passed 86 staging checks each on 4931d293.

The 8,353,955-byte image saves 13,100 bytes. Including the 414 replaceable
bytes, this leaves 35,066 escaped bytes for both evidence documents, 5,531
above the historical estimate. Actual evidence still needs measurement.
There are 671 application callbacks across 22 groups and 166 generic
callbacks on these module hashes. Past approvals for different modules
have not been carried forward. This remains an isolated development image.

#### Reproducible fail-closed ownership path (`b4a459dd → ec60d712 → 341c2a63`)

After the fail-closed `provider-ownership` fix, `response.account`'s first `$let`
binding is compacted (e.g. `z0` instead of `items`) inside the expanded Studio
service. `bootstrap/provider-ownership.mjs` resolves that binding name dynamically
from `rule.output.$transition[1].$let[0][0]`, keeping the standalone image
unchanged at `4fd27901…18df` (`8,370,093` bytes) while allowing `studio-review.mjs`
and `compact-scopes.mjs --lexical --ownership` to run cleanly from `b4a459dd`
alongside the existing `f123d41c → 4931d293` baseline.

```sh
export ADMISSION="$PWD"
(cd "$JOURNEYS" && node --max-old-space-size=2400 bootstrap/account-observation.mjs "$ADMISSION/build/draft-signing.json")
node --max-old-space-size=3100 bootstrap/studio-review.mjs "$JOURNEYS/build/account-observation.json"
node --max-old-space-size=2500 bootstrap/compact-scopes.mjs --lexical --ownership
node tests/compact-scopes.mjs --lexical --ownership
node --expose-gc tests/stage.mjs --bundle build/lexical-ownership.json
node --max-old-space-size=1900 tests/provider-ownership-failclosed.mjs --base build/handoff-files-child.json --fixed build/lexical-ownership.json
```

Verified bit-for-bit from `handoff-files-seed.json` (`41a1919f`) through
`runtime-expanded.json` (`89efdfd3`), `combined-handoff.json` (`1497af91`),
`publisher-combined-view.json` (`dc37ea01`), `draft-signing.json` (`66341217`),
and `account-observation.json` (`b4a459dd`):

- `studio-review.mjs` emitted `ec60d712515a39fc4c72f5b2eacc25b69cb4eee8ba3f66b352a691ef2f3c158c` (`8,368,571` bytes), identical on its rebuild.
- `compact-scopes.mjs --lexical --ownership` emitted `341c2a63c7ca847c9bff7b45439cd1f22f5fa7d89586e8397c0f2fd85dfc01c7` (`8,355,471` bytes, `saved: 13,100`, `remaining: 33,137`, kernel `8c8a932fd4187a059574e7773d55145b7e2e8daa2976370caed2ab3b61c472be`).
- `tests/compact-scopes.mjs --lexical --ownership` reversed all **161** services / **433** names (`11` excluded cases) with identical callback decisions (**671** model-target, **166** generic; no site approvals carried over).
- `tests/stage.mjs --bundle build/lexical-ownership.json` passed **86/86** native + **86/86** portable.
- `tests/provider-ownership-failclosed.mjs --fixed build/lexical-ownership.json` passed the compacted `z0` binding unit check and refused **20** second-read + **8** index faults per engine with `IDENTITY_PROOF_REQUIRED` and **0** publish calls while preserving empty-index links, owner renewal, and conflict refusal.

#### Comparing earlier site reviews on 4931d293

Run `node tests/studio-site-comparison.mjs`. The [16 occurrences](studio-site-comparison.json)
match the exact source texts in [primitive review](primitive-review.json) and the
guarded studio-paths entry in [Studio primitives](studio-primitives.json).
The comparison requires one owner, a single matching callback in the right
group, the expected bytes at the inventory location and a matching digest.
It rejects a moved coordinate or altered digest. Both inventories independently
locate all three edge sites. This comparison does not classify them.

Use BRIDGE at [0c72a14](https://github.com/afflom/prism-console/blob/0c72a14/docs/evidence/publisher-bridge.md#handoff-model-integration).
Build both publisher-studio.json and publisher-studio-review.json there. Run
`node --max-old-space-size=2300 tests/provider-link-ownership.mjs --studio-review "$BRIDGE"`.
The [private ownership replay](studio-review-ownership.json) checks that
the two translators are identical. With synthetic provider proofs, 433e8309
reproduced the duplicate binding. Both engines on 574b3a3e refused the
conflict without writing and preserved the owner's login. Each engine also
passed the multi-identity and explicit-unlink controls. Hosted enrollment
and authentication remain outside this test.

#### Independent review of the 16 occurrences

[The coordinator approved these sites](https://github.com/afflom/prism-console/pull/8#issuecomment-7974936873)
only on 4931d293. The verifier requires that complete image hash and the
12e5e857 and c59ad503 module hashes. The owner, group, name, kind and exact
body digest checks remain in place. Rerun tests/studio-site-comparison.mjs
and tests/compact-scopes.mjs --lexical. A change to either module or to a
third asset removed all 16 classifications. Changes to coordinates, names
and body digests failed on each inventory. Removing those exact annotations
restores the original callback inventories without any other difference.

The [new count](lexical-approved.json) is 655 application callbacks in 22
groups and 182 generic callbacks. The original lexical-review.json records
the pre-review count. The approval does not cover the private translator,
a generated child or the remaining application callbacks.

#### Exercising the combined review rules

From the 4931d293 build with draft-signing.json present, run

```sh
node --max-old-space-size=2700 tests/handoff-review.mjs --studio --update
node --max-old-space-size=2700 tests/handoff-review.mjs --studio --portable --update
cmp build/lexical-{native,portable}.json
node --expose-gc tests/stage.mjs --bundle build/lexical-native.json
CHROMIUM=/usr/bin/chromium node --max-old-space-size=2450 tests/studio-paths.mjs --review --browser
```

The [native run](lexical-native.json) compared 69,591 cases against the
original controller. All decisions and outgoing requests agreed, including
3,430 refusals. Some error text differs. The [portable run](lexical-portable.json)
repeated 187 cases including the valid journeys and edited size limits.
Both engines reproduced the installed image, refused 12 invalid edits and
emitted the same 5b9729a2 child after setting the review part limit to
30,000. The child accepted 30,000 bytes and refused 30,001, and passed
86 staging checks on each engine. [Chromium](lexical-browser.json) previewed
the field style, review part limit, account read count and signing limit
through the graphical controls. These are local tests with fixture identities.

#### Runtime admission on 4931d293

Reproduce from build/dispatch-model after the lexical build. Copy the reports
to docs/evidence before running the admission check, which compares the
committed observations against the input image.

```sh
export CHROMIUM=/usr/bin/chromium
git show 8784ea801e94bf84149095b3eafada35af5f5181:build/dispatch-model/tests/self-generation-engines.mjs > build/generation-check.mjs
node tests/compiler-service-browser.mjs --review-scopes --direct
node tests/compiler-service-browser.mjs --review-scopes --bindings
node tests/integrated-runtime.mjs --review-scopes
node tests/runtime-isolation.mjs --review-scopes
node tests/runtime-lineage.mjs build/generation-check.mjs --review-scopes
node tests/isolated-generations.mjs --review-scopes
cp build/lexical-{fields,bindings,generation,isolation,lineage,isolated-generations}.json ../../docs/evidence/
node tests/runtime-admission.mjs build/lexical.json --review-scopes
cmp build/runtime-admission.json ../../docs/evidence/lexical-admission.json
cmp build/runtime-declaration.json ../../docs/evidence/runtime-declaration.json
node tests/runtime-admission.mjs build/lexical.json --review-scopes --require-acceptance
```

The last command must fail with `Unresolved runtime inventory`.
The [report](lexical-admission.json) counts 655 application callbacks across
22 groups and 182 generic callbacks. Chromium submitted all [158 forms](lexical-bindings.json)
and [27 direct controls](lexical-fields.json) at the request boundary.
The 25 earlier controls still match their previous request digest after
normalizing the source revision. These interceptions do not prove compilation
of every possible edit.

Both engines generated [42 outputs across nine targets](lexical-generation.json).
The [isolated run](lexical-isolated-generations.json) reproduced the same
4931d293, fadc0be7 and ade545c9 sequence as the [lineage run](lexical-lineage.json)
with three refused source reads, a refused subprocess and zero fetch attempts.
Live publisher eval_rule on ranks 30 and 32 for the unchanged declaration
and the two isolated counterexamples reproduced [four refusals](runtime-publisher.json).

#### Initial Studio operation

This isolated experiment starts at 4931d293. It leaves the publisher and
release inputs unchanged. From build/dispatch-model run

```sh
node bootstrap/studio-operation.mjs
node tests/studio-operation.mjs
node tests/studio-operation.mjs --portable
cmp build/studio-operation-{native,portable}.json
CHROMIUM=/usr/bin/chromium node tests/studio-paths.mjs --browser --operation
CHROMIUM=/usr/bin/chromium node tests/studio-paths.mjs --browser --operation-child
```

The initial choice comes from the UI model. The editor permits first or a
declared template key. The controller applies it only on first population
and falls back to the first offered operation if unavailable. The compiler
shares navigation and route expressions within the existing binding and
node limits. Both engines refused seven invalid inputs including inherited
property names, emitted the same d91fa263 child and reverted byte for byte
to 3b87e43d. The new image is 8,356,085 bytes. Chromium previewed the
[preference](studio-operation-browser.json) and its
[reversal](studio-operation-native-browser.json) and matched both the
selection and initial payload to create_prism and record_otel_signal
respectively on fresh pages. The vocabulary, hint rendering and other
controller decisions still require review. No generic approval transfers.

#### Browser measurement capacity

Run `node bootstrap/measurement-fit.mjs "$JOURNEYS/build/measurements.json"`
from build/dispatch-model with JOURNEYS pointing at the #27 dispatch-model
directory. This uses the 9be5f4e2 experiment, separate from the Studio
operation experiment. The controller rewrite reverses its local identifier
changes and verifies parsed tree equality across whitespace changes. It
keeps the previously reviewed handoff functions out of renaming. With FIT
set to the absolute path of build/measurement-fit.json, repeat in #27
after generating its measurement-parent.json.

```sh
CHROMIUM=/usr/bin/chromium node tests/measurement-browser.mjs "$FIT" build/measurement-fit-browser.json
node tests/measurement-review.mjs "$FIT" measurement-fit-browser build/measurement-fit-report.json
```

The [comparison](measurement-fit-report.json) matches all 26 rows and the
same six negative checks, retaining the unauthenticated J-14 failure.
The image occupies 8,356,485 bytes. The 32,536 bytes for the evidence pair
leave 3,001 bytes above the previous estimate. Actual evidence, independent
callback review and combined installation remain outstanding.

#### Preserving reviewed graph helpers

The earlier bc88f9d9 experiment fails exact surface helper review. Keep it
as a negative control. Repeat the measurement-fit command with
`--preserve-helpers` to exclude the complete graph helper slot and produce
8da9de8e and the combined Studio image b0e2a65d. Run
`node tests/measurement-helpers.mjs`. Both pass the unchanged helper checks
with 664 application callbacks and 166 generic callbacks across their new
module hashes. The previous 16 site approvals have not been transferred.

With FIT set to build/measurement-combined.json's absolute path, repeat
the two #27 commands above replacing measurement-fit-browser and
measurement-fit-report with measurement-combined-browser and
measurement-combined-report. The [combined comparison](measurement-combined-report.json)
matches all 26 rows including the J-14 refusal. The combined image uses
8,358,993 bytes, leaving 30,028 bytes for both documents, 493 bytes above
the historical estimate. Only actual evidence can establish fit.

Run `node tests/studio-site-comparison.mjs --combined` for the
[16 callback comparisons](combined-site-comparison.json) against 4931d293.
All callback spans match. Fifteen enclosing functions are byte-identical.
checkPersonalStatement is two bytes shorter with the same syntax tree
after excluding source positions. The comparison grants no approvals.

### Combined image after callback review

[Independent review](https://github.com/afflom/prism-console/pull/8#issuecomment-7976502487)
covers 13 browser and three edge sites only on b0e2a65d with the exact
55d311e4 and c59ad503 modules. Both comparison runs now exercise refusal
of changed modules, changed image, renamed, moved and modified callbacks.
The preserved image remains at 664 and 166. The reviewed combined image
has 648 model-target callbacks across 22 groups and 182 generic callbacks.

Repeat the 4931d293 commands above with --combined-scopes in place of
--review-scopes, build/measurement-combined.json as input and combined-
in place of lexical- for output reports. Compare build/runtime-admission.json
to [combined-admission.json](combined-admission.json). Chromium submitted
all 28 direct edits including setStudioOperation with record_otel_signal
and all 158 forms. After normalizing expectedSource and excluding only
that additional edit, both request sequences match 4931d293. Native and
portable runs matched 42 outputs for nine targets and the two successors
91aa4032 and 82f8b927, including in isolation. The declaration and
rule revision match the previous publisher inputs. Both local engines
still refuse ranks 30 and 32. The required acceptance run stops at
Unresolved runtime inventory. No fresh publisher release was submitted.

### Additional primitive review on b0e2a65d

Run `node tests/combined-primitives.mjs` against the exact combined image.
The [19 proposed sites](combined-primitives.json) include ten byte and
encoding helpers, four argument adapters for WebAssembly exports and
five stream callbacks. The two nested helpers in the byte functions and
two nested handlers in the stream are counted individually. The test
checks both inventories for edge sites, all source bytes and locations,
and 95 negative controls. It exercises canonical ordering, malformed
base64url, byte boundaries, argument order, propagated failures, stream
cancellation, abort and enqueue failure. The export adapters select
specific exports and the stream has a fixed keepalive interval. These
choices are included for independent review. No approval is implied.

### Modeled `execEffect` dispatch policy

The standalone [`edge-effect-policy` slice](../../build/dispatch-model/bootstrap/edge-effect-policy.mjs) moves `execEffect`'s dispatch rules from [models/edge-effect-policy.json](../../build/dispatch-model/models/edge-effect-policy.json) (`allowedOps`, `requiredScheme`, `delegatedPrefix`, `fallbackStatus`, `timeoutStatus`, fetch timeout/retries/methods/suffixes/headers, cache TTL bounds) into `compiler.edgeHost` with strict `INVALID_EDGE_EFFECT_POLICY` checks (`timeoutMs` in `1000..60000`, `retryAttempts` in `1..3`, `defaultTtlSec` in `1..3600`, all other fields pinned) and eliminates the three nested callbacks (`batch` `.map`, `fetch_cid_batch` `.map`, `r.text().catch`). The transform adds zero bindings (inlining policy reads to preserve the 8-binding limit), stays within the 8-check limit (folding into the last check's `unless` with `$all` when 8 checks are already present), and inserts `;const edgeEffectPolicy=` before `;const releaseModel=` and `;const edgeCalls=` to match `edgeProtocol` in [verifier/protocol.mjs](../../build/dispatch-model/verifier/protocol.mjs).

The [review record](edge-effect-policy-review.json) (built from `handoff-files-seed.json`, `41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d`) verifies:

- Child bundle `65c690711d23e0cfe46c44a3305802158f597233b8c95e496aa07cb7c46f6000` (`8,367,673` bytes, `+9,063` bytes, kernel `4cbcfd856cd54a2f29537c87a781200fb87a5939aa41adcfc88440abbfdef238`), byte-identical on `native` and `portable`.
- Composition check (`--compose-check`) against an 8-binding, 8-check `compiler.edgeHost` containing `releaseModel` and `edgeCalls` confirmed `bindings: 8`, `checks: 8`, and `edgeEffectPolicy` placed before `releaseModel` and `edgeCalls` (`releaseModel`'s trailing slice intact).
- `execEffect` callback count drops **`4 → 1` (`-3`)** in both AST analysis and `edgeCallbackInventory`.
- All 10 ops exercised against the real emitted `execEffect` (including parallel `batch` and `fetch_cid_batch`, non-HTTPS refusal, GET and `/retrieve` retries, throwing `r.text()` fallback, `uor_cap1.` verification, and TTL clamping).
- Edited policy (`timeoutMs: 25000`, `retryAttempts: 3`, `defaultTtlSec: 7`) rebuilt identically on both engines to `3a81d09e0cce480f64d8835752f763b4d11593bc06491ff60f2ccaccad3b3c65` (`8,367,673` bytes) and enforced the new timeout, retry count, and default TTL.
- All **14** invalid policy mutations were refused with `INVALID_EDGE_EFFECT_POLICY` (`--native-negatives` on this rebuild; all 28 dual-engine refusals passed on the prior rule).
- `tests/stage.mjs --bundle build/edge-effect-policy.json` passed **86/86** native + **86/86** portable.

No host-site classifications, `combined-primitives.json`, `combined-admission.json`, `host-sites.mjs`, or operator pins were modified.

```sh
node --expose-gc --max-old-space-size=2400 tests/edge-effect-policy.mjs --compose-check
node --expose-gc --max-old-space-size=2400 bootstrap/edge-effect-policy.mjs
node --expose-gc --max-old-space-size=2400 tests/edge-effect-policy.mjs --native-negatives --out ../../docs/evidence/edge-effect-policy-review.json
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/edge-effect-policy.json
```

### `executeMachine` callback reduction

The [transform](../../build/dispatch-model/bootstrap/edge-machine-callbacks.mjs)
replaces four array callbacks with loops. WebAssembly reads host properties
to link 31 imports. The proxy returns a callable guard that throws if invoked.
Throwing on property access prevented even a valid transition from running.
The transform recognizes the original body and its exact compacted digest.

| Input | Output | Bytes | Total edge library callbacks |
| --- | --- | ---: | ---: |
| [Seed](edge-machine-callbacks.json) | `ee8e41a7` | 8,358,968 | 190 → 186 |
| [Clock and effects](clock-machine-review.json) | `dff33217` | 8,342,931 | 199 → 195 |

Both images rebuilt identically on native and portable engines. Each
engine checked 81 transition entries through the emitted kernel loader
and passed 86 staging checks per image. Nine focused controls covered
invalid requests, two valid transitions, a table mismatch and two forbidden
host calls. The transform refused a second application. The six sibling
digests stayed fixed. The preview count fell from 24 to 20 and the machine
count from seven to three (`executeMachine`, `deny`, `get`).
These are isolated rebuilds. Neither inherits publisher approval.

Use the [combined image](clock-effects.md) for the second input.

```sh
for input in handoff-files-seed clock-effects
do
  node --expose-gc tests/edge-machine-callbacks.mjs --bundle "build/$input.json" --out "build/$input-review.json" --image "build/$input-machine.json"
  node --expose-gc tests/stage.mjs --bundle "build/$input-machine.json"
done
```

## Integrated account and signing image

[The actual declaration run](owner-runtime/runtime-admission.json) for
1b420669 used the [six reviewed reports](owner-runtime/owner-review-index.json).
Both engines reproduced 42 outputs, nine models and the same two
successors. Chromium submitted 158 forms and 33 direct edits. The new
write-attempt, account-selection and guest-label controls were additional
to the prior sequence. The test still compares every retained request
with the prior review after normalizing expectedSource.

The declaration, rule revision and native and portable results matched
the recorded publisher evaluation. There are 831 generated functions and
zero inherited Wasm functions. After the [handoff review](release-sites.md),
20 of the 21 application groups contain pending decisions. The inventory
counts 617 application callbacks and 219 generic callbacks. All 836
callbacks remain accounted for. Runtime acceptance remains
false. A successful comparison here means the negative declaration is
substantiated. The acceptance command still fails.

From build/dispatch-model, reproduce [the corrected image](measured-profile.md).
Set GEN to the #36 tests/self-generation-engines.mjs with digest
68bc1f8406496d49ec71b03125864b0b854b41701b82391ef4135d046c79ddbb.
Use Node 24 and set CHROMIUM to the installed browser executable.

```sh
image=build/measured-owner.json
digest=1b420669d0d602fe533d1515da5f2928326242d7d111b4acdd91254b98e9f7ef
edge=5233cefb3403e68ff830b4f7cb906c7ae9988f298bf67c94a701b0cc0f067d03
set -- "--successor=$image" "--image-pin=$digest" "--edge-pin=$edge"
node tests/compiler-service-browser.mjs --bindings "$@"
node tests/compiler-service-browser.mjs --direct "$@"
node tests/integrated-runtime.mjs "$@"
node tests/runtime-isolation.mjs "$@"
node tests/runtime-lineage.mjs "$GEN" "$@"
node tests/isolated-generations.mjs "$@"
node tests/index-successor.mjs "$@" --reports=build --index=build/new-review.json
```

For a new build independently review the six reports, request hashes,
image and index before choosing a new index pin. Reports are named with
the full image digest. To compare the checked-in observation, run

```sh
dir=../../docs/evidence/owner-runtime
pin=4498c56189785656acf7887542acff01bd6b2e490bd836eeba000aed4fb5ea89
set -- "$@" "--reports=$dir" "--index=$dir/owner-review-index.json" "--index-pin=$pin"
node tests/runtime-admission.mjs "$@"
node tests/runtime-admission.mjs "$@" --require-acceptance
```

### #36 runner compatibility

The same GEN argument now accepts #36 at 35dd26bb, digest
feba889df11049f78a3756af0fe0aa96675ea6e838c2c84aab1faf048ff7b844.
I exercised its CLI on the corrected 1b420669 build in a separate
workspace with the same chunk-policy inputs. Both complete reports matched
the earlier lineage, including the three parent refusals, kernel and image
digests, and widths for each generation. The individual CLI file digests
were 86acca1add66697df2b4d11a6d8e0497c47afde25339dd20553c0c9280ae31df
on native and 14aa74d77197279455443fb9c4a33a25b02b365ecf3a6683a498d612bbdaf92c
on portable.

## Browser rule table during a declaration change

Run `node tests/rule-table-review.mjs` from build/dispatch-model with the
[combined build](compiler-parts.md) in build/combined-live.json. The test
recomputes the table digest independently and checks both browser references
against the emitted rule table.

The control on `6d0bb02f` declares both capabilities false. The negative
test changes the two flags in memory to exercise the compiler's projection.
The old verifier always reconstructed the control digest `30432789` even
when the compiler and browser both emitted `bbb63d4a`. Only the runtime
completion field belongs in the rule table. A change to graphical authoring
alone must leave that table unchanged.

This comparison verifies that the browser displays the policy the compiler
emitted. It cannot establish either runtime claim. The independent inventory,
authoring observations and publisher evaluation are still required. The
altered input stays in memory and never enters the release evidence.

### Independent compile coverage

Run `node --max-old-space-size=2800 tests/compile-coverage.mjs` with
build/combined-live.json, then `node tests/compile-targets-review.mjs`
with the earlier handoff-files-child control. Native and portable
reproduced the 832 modeled functions and both negative flags on 6d0bb02f.
Both engines also compiled the same input with both flags asserted in
memory. The independent receipt review refused that input because the
application inventory is incomplete. The test also rejects changed counts,
mixed bodies, missing or malformed flags, stale rule tables, changed
emitted capabilities, missing pins, omitted controls and missing isolation
observations. It never installs the altered input.

The receipt verifier checks the emitted model digest after removing the
source's previous modelKappa, reconstructs the function and handler counts,
and checks both flags against the source. The rule table repeats only
inPrismRuntimeComplete. A positive flag additionally requires a complete
inventory and the three independently reviewed inputs that precede
generation. Pass `--reports=DIR`, `--bindings-pin=SHA256`,
`--fields-pin=SHA256` and `--isolation-pin=SHA256` to
tests/integrated-runtime.mjs with the successor arguments. The reviewer
must supply the pins independently of the candidate. This keeps generation
independent of its own report. The six-report admission check and publisher
evaluation still apply. No positive subject has passed them.

## Preparing and checking a declaration on a reviewed successor

Use Node 24 and set CHROMIUM to the local browser. From build/dispatch-model,
supply the image path and independently checked SHA-256 digests of the image
and emitted edge worker. Each run writes reports under build/review-IMAGE_SHA.
Run the following phases separately so the report reviewer can check them.

```sh
bash tests/declaration-run.sh observe "$image" "$imagePin" "$edgePin"
bash tests/declaration-run.sh generate "$image" "$imagePin" "$edgePin" "$bindingsPin" "$fieldsPin" "$isolationPin"
bash tests/declaration-run.sh prepare "$image" "$imagePin" "$edgePin" "$indexPin"
```

Observation records Chromium form submissions, direct field edits and both
isolated rebuilds. Generation checks the three supplied report hashes before
running either compiler. It also compares the normal and isolated generation
chains and creates an index of all six reports for review.

Preparation requires a complete callback and kernel inventory, all six reports
on that exact input and the reviewed index hash. It recomputes the capabilities
from those observations and attempts two rebuilds with the updated declaration.
The edge worker and runtime library must stay identical. Check the rule table
against its original fields with only the completeness flag and digest updated.
Reconstruct the controller by replacing its single Testnet program with the
verifier's projection of the updated model. Check every kernel byte against
an independent assembly. The two shorter booleans change the embedded
capability record, its length and the addresses of the next three literals
in their loads and data segments. Require an exact assembly round trip on
the original kernel before applying those edits.
Only matching, unsigned bytes are written to a new file. No publisher verdict
or acceptance record is produced. Preparation refuses --require-acceptance.

Review the new digest and its callback bindings. Repeat observe and generate
with the new image, new pins and fresh reports. Evaluate the resulting
declaration and both counterexamples against the publisher's rank 30 and 32
rules. Record the returned values in runtime-publisher.json with the exact
declaration SHA-256 and rule revision, then run the acceptance check.

```sh
bash tests/declaration-run.sh verify "$candidate" "$candidatePin" "$edgePin" "$candidateIndexPin"
```

The negative control is `node tests/declaration-controls.mjs` on shared-exchange.
It rejects an unpinned input, combined preparation and acceptance, and the
unfinished inventory through both the CLI and the preparation function.
Both engines reproduced the unchanged a33da371 image byte for byte.
An in-memory counterexample on a33da371 and 7199852d sets both flags early.
Both engines must agree with each other and the independent projections,
and the unreviewed image must fail runtime review. Controller drift, a changed
edge worker, the old kernel and the old rule digest must each fail separately.
The counterexample writes no candidate.
The phase runner also rejected a wrong image hash, a wrong edge hash, absent
observations, an incomplete inventory and a missing index. A positive declaration
still requires the completed shared build and its own independent observations.

### Live publisher replay before verification

From build/dispatch-model, after independent review of the candidate
digest and before running the verify phase, capture the live observations
separately from the reviewed evidence.

```sh
node tests/runtime-publisher.mjs "$candidate" "$candidatePin" --live > build/runtime-publisher-observed.json
diff -u ../../docs/evidence/runtime-publisher.json build/runtime-publisher-observed.json
```

The comparison will differ when the declaration changes. Check the
declaration digest, both actual results and both counterexamples against
the independent local results before updating the evidence. A successful
capture can record refusals. Only the verify phase tests acceptance.

This uses public MCP get_workspace before and after four prism_compile
eval_rule calls. It sends the declaration and the reviewed expressions,
without credentials or staging. On 7199852d the replay reproduced
runtime-publisher.json byte for byte, including refusals for both ranks.
A changed image pin stopped before the first request. Isolated response
tests also rejected a changed parent before or after evaluation, an
uncompiled response, a passing counterexample and a mismatched RPC id.

The publisher input check accepts two exact encodings. For each, verify
both embedded digests and require agreement between the two flags and
the rule table. Reconstruct the original false declaration and table,
recompute their digests and compare both byte hashes to the reviewed
outputs in verifier/policy.json. This retains the original predicate
bytes even when the table digest changes.

Run `node tests/runtime-rule-controls.mjs` with build/self-test.json.
Both encodings passed offline. Eight substitutions failed, including a
different predicate with a fresh digest, reordered ranks, a hidden host
dependency, split flags and stale tables. The live replay of 9962ec63
reproduced the negative publisher record byte for byte. No positive
evaluation is inferred from that control.

### Unsigned declaration and callback comparison

The six [development reports](runtime-9962ec63/) for the self-test input
reproduced the same index after the three observation digests were
[reviewed independently](https://github.com/afflom/prism-console/pull/8#issuecomment-8015129775).
Both normal and isolated chains produced f430318a then e9ef02b6.
Native and portable compilation agreed on 42 outputs and nine targets.

From build/dispatch-model, after building `--self-test`, reproduce the
unsigned distribution from the reviewed index.

```sh
base=9962ec634cb747c63e9e30b658c590a4847de560fab97357cca82ce80109898f
edge=3f64f55b23835b7cc6ad3b0a2112080016389b60fff2831c328a744223708818
index=c7abb6b65e1e8b3e1827086080aa4636e0688b630dc98f036a5fdae288c44348
cp ../../docs/evidence/runtime-9962ec63/review-"$base"-*.json build/
bash tests/declaration-run.sh prepare build/self-test.json "$base" "$edge" "$index"
node tests/declaration-inventory.mjs
```

Both engines produced 8,222,949 bytes, SHA-256
`b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909`.
Two [independent](https://github.com/afflom/prism-console/pull/8#issuecomment-8015199044)
[rebuilds](https://github.com/afflom/prism-console/pull/8#issuecomment-8015252100)
agree. Declaration SHA-256 is
`3a505032ca3a210f8fb998bb9277eefda2e3c55015e2fa0af9eb5ff591c5e02f`
and rule table SHA-256 is
`d706f2377d44e39201bf1849602fb7788ade04a824b8f5a5613da9d505d6616a`.
Only the two booleans and recomputed model digest differ in the source.
The inventory comparison matched all 935 callback records and their
classifications. Each image has 832 generated functions, no inherited
functions and no unreviewed application callbacks. This registers only
the exact unsigned image. It does not grant publisher approval.

### Published evaluator results on b65ab7b1

On the development image 9962ec63, the independently reviewed report
index c7abb6b65e1e8b3e1827086080aa4636e0688b630dc98f036a5fdae288c44348
produced identical unsigned output on both engines. From build/dispatch-model
use the original reports in ../../docs/evidence/runtime-9962ec63 as the
input to preparation. The new image is 8,222,949 bytes.

```sh
s=b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909
edge=3f64f55b23835b7cc6ad3b0a2112080016389b60fff2831c328a744223708818
image=build/unsigned-$s.json
node tests/publisher-verdict-review.mjs build/self-test.json "$image"
node tests/runtime-publisher.mjs "$image" "$s" --live > build/declared-verdict.json
cmp build/declared-verdict.json ../../docs/evidence/runtime-publisher-3a505032.json
bash tests/declaration-run.sh observe "$image" "$s" "$edge"
```

The Prism connector and direct replay on stable 1.51.0 gave the same
[positive record](runtime-publisher-3a505032.json), SHA-256
1840c170ce07ec82bfa68a8a7710dccb86f11b243f81238407b037a355181e0d.
Both actual predicates passed and both counterexamples failed. Native and
portable agreed with the live results for both the old declaration and
the new one. Ten substitutions failed. The verifier retains the older
negative control and requires exactly one record for the declaration,
the same rule revision, publisher, stable parent and both engine results.

[Fresh observations](runtime-b65ab7b1) cover 158 form submissions, 42
direct edits and two isolated builds on the unsigned image. Use their
own digests for generation. These records do not establish a signed
release, completed journeys or a successful full receiver run.

### Accepted runtime on the unsigned declaration

The [declaration bytes](runtime-b65ab7b1/runtime-declaration.json) hash to
`3a505032ca3a210f8fb998bb9277eefda2e3c55015e2fa0af9eb5ff591c5e02f`.
The [admission report](runtime-b65ab7b1/runtime-admission.json) records
both engines, 158 submissions, 42 direct edits, two isolated successors
and runtime.accepted true. Both engines and the live publisher agreed on
the two actual predicates and rejected both counterexamples. The
[rule revision and publisher verdict](runtime-publisher-3a505032.json)
apply only to that declaration. Reproduce after preparing the unsigned
input above.

```sh
pin=b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909
edge=3f64f55b23835b7cc6ad3b0a2112080016389b60fff2831c328a744223708818
index=1cc0f9a0ad61c13be53f1a31bc7f212a35a45072231ec0a2096553eb06137e00
cp ../../docs/evidence/runtime-b65ab7b1/review-"$pin"-*.json build/
node tests/publisher-verdict-review.mjs build/self-test.json build/unsigned-"$pin".json
bash tests/declaration-run.sh verify build/unsigned-"$pin".json "$pin" "$edge" "$index"
```

### Independent assembly after declaration

The #27 review.test projection reproduced the bound image
`8a92c81526216b4a44412467029d6429090db2d47ce827a1896ba35c2facf5fd`
and isolated installation
`23d751bf8682ea08c27addd5c99c495da0ead7de5768191c6ff2738cefb81294`.
Place the latter at build/publisher-declared-review.json and run
`node tests/signing-assembly.mjs --declared-runtime`. All compiler service
rules match 9962ec63. Only the exact new installation is accepted for
this parent. Independent assembly of the two record bindings and 42
assets produced kernel
`e65233609b577298d17ed592ea2d949101fd632d79363fa2880bef6bb4457365`
and 8,231,128-byte successor
`98ab664e70cdbe2644fef25b11aa4253685149b1711d2c3987eb11434a84c7e1`.
Both engines reproduced those bytes with releaseReady false.
