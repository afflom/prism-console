# Workspace editor and compiler controls in the source model

The `rebuildWorkspace` group is the part of the console that edits the workspace, previews a
change, saves it privately, hands it over and runs Testnets. It also checks every release that
the compiler returns. Its checks, requests, reports, layouts and messages were code. They are now
in [one model](../../build/dispatch-model/models/workspace-editor.json) that the compiler projects
into the console.

| Image | SHA-256 | Bytes | Left |
|---|---|---|---|
| Before, [`--routed-text`](named-text-test.md) | `dad17f6f…` | 8,304,815 | 83,792 |
| After, `--workspace-editor` | `f450f767…` | 8,317,949 | 70,658 |
| [`--authority-text`](authority-sites.md) | `d96a42f5…` | 8,311,703 | 76,904 |
| After, `--authority-editor` | `c20e4001…` | 8,324,833 | 63,774 |
| Newest build, `--identity-observations` | `99642ea5…` | 8,319,637 | 68,970 |
| After, `--observed-editor` | `9bea3a7a…` | 8,332,767 | **55,840** |

The step costs 13,134 bytes. The two evidence documents need about 29,100, so about 26,700 are left.

Files: [code](../../build/dispatch-model/src/workspace-editor.js),
[transform](../../build/dispatch-model/bootstrap/workspace-editor.mjs),
[pins](../../build/dispatch-model/verifier/workspace-editor.mjs),
[test](../../build/dispatch-model/tests/workspace-editor.mjs), [report](workspace-editor.json).

## What the model holds

| Field | Decides |
|---|---|
| `steps` | What must be true at each point, and the message when it is not |
| `reports` | The fields of the release subject, and what each result shows |
| `paths`, `entries`, `digests` | Which files are checked, and against which digest |
| `compiler`, `drafts`, `verifier`, `artifact`, `registry` | The tools that are called and their fixed arguments |
| `refusals` | The message for each refusal of a Testnet command |
| `models`, `inputs`, `layouts` | Which form needs which data, which inputs it offers and which fields it shows |
| `texts` | Every other label and message |

The compiler refuses any other rule set before it emits the console. No rule has an edit form
yet. `ui.configuration.authoring` keeps the actions and modes it already held.

## Proof

- **Same behavior:** 8,000 random sessions of one to six clicks, with broken, late and refused
  replies and 32 ways for a release to be wrong. Requests, page, messages, stored cursors and
  state equal those of `dad17f6f`.
- **In 374 of them the old code failed on a broken reply with an error such as “Cannot read
  properties of undefined”.** The new code stops at the same click, after the same requests, but may
  name the reason. What follows in those sessions is not compared.
- **Every rule matters:** change any of the 322 rules and values, and some session differs.
- **A real edit:** both consoles preview one transition with the compiler's own answers, run the
  generated kernel over 81 state and event pairs, and show the same page.
- **Other rules are refused:** five changed models, such as a public draft or no check of the
  kernel, return `BAD_CONTROLLER_PROJECTION`.
- **Changes are caught:** each of the 43 functions was changed in the library and in the served
  file together. The release review refused every one. None of the 14 old functions was pinned.
- **The release still works:** both engines reproduce every image above. `f450f767` and `c20e4001`
  pass 86 staging checks per engine and #31's ownership checks (37 and 26, at `a945f6c5`).
- **#30's journey** at `d1c7c07d` completes on both engines on a private copy of an earlier build of
  this step, `d2662f13…`: 394 staged records, 7 refused submissions and 9 refused private reviews. Its console is
  the same as in `f450f767`, byte for byte. Only the compiler's check of the model moved.
  One recorded text differs, as [before this step](named-text-test.md).
- On `9bea3a7a`: both engines, `runtimeReview` (which pins the same functions), 86 staging checks per
  engine and the ownership review. The 8,000 sessions ran on `f450f767`, which has the same model and rules.
- **Original comparison omitted** Chromium and a live Testnet. The independent Chromium run follows below.

**Stricter in one way:** where two values must be equal, two missing values no longer count as
equal. A release without a parent revision, for example, is now refused. The images here all have one.

I dropped five rules that could never decide, because another rule of the same step refuses
the same cases, and a sixth because every preview holds an edit.

## For the reviewer

The group remains partially open. It had 61 callbacks and has 93, because long functions are now 43 short
ones. Decisions in **bold** are still code. Hashes are in the report.

| Function | Callbacks | What it does |
|---|---|---|
| `rebuildWorkspace` | 5 | Checks a release. **Order:** reply, size, kernel, source, every file, console model, entry files, release subject |
| `compileLiveBundlesInPrism` | 1 | Rebuilds and shows the report |
| `showWorkspaceGraph` | 6 | Draws the build graph as text |
| `executeMachine` | 7 | Runs **every** state and event of all machines in the generated kernel and compares each result. Any host call is refused. Names its five errors in code |
| `drawMachine`, `machineField`, `checkTransitions` | 5 | Draw a machine and check an edited transition |
| `deskStep`, `deskText`, `deskLabel`, `deskShow`, `deskReport`, `deskWays`, `deskLayout`, `deskCall`, `deskRefusal`, `nextLabel`, `targetName` | 13 | Apply the model. **A step without rules fails.** `deskWays` needs one of several rule lists |
| `serviceField`, `selectedFields`, `showContract` | 5 | Show the selected field or contract |
| `selectService` | 2 | Opens a form. **A late answer for an earlier form is dropped** |
| `selectRecord`, `selectInterface`, `selectInputs`, `selectContract`, `selectModel` | 14 | Fill one kind of form each |
| `listFields` | 2 | Lists the constants of a service, by `authoring.constants` |
| `workspaceRequest`, `draftRequest`, `savedDraft` | 3 | Send one request. **A draft request needs the draft key** |
| `pinWorkspace` | 1 | **Stops if the stable workspace changed since the first look** |
| `clearReview`, `restoreMenus` | 7 | Forget a review, add the menu entries of a private revision |
| `editWorkspace` | 2 | Routes a click. **One at a time, and any failure clears the review** |
| `readRegistry`, `editTestnet`, `applyCommand` | 11 | Read the Testnets, build, run or change one. **Order:** read, move old cursors, same owner, reviewed head, then send. Afterwards read again |
| `inspectTestnet` | 1 | Runs the Testnet of a private revision |
| `prepareHandoff` | 3 | **First click reviews, second click saves, and only if nothing changed in between** |
| `saveRevision`, `openRevision` | 3 | Save and reopen a private revision. **Three patterns for its id are code**, since admission refuses patterns built from text |
| `previewRevision` | 2 | Builds an edit or a reopened revision and checks it before it is kept |

## Reproduce

From `build/dispatch-model`, with the parents built as in [authority-sites](authority-sites.md):

```sh
node --max-old-space-size=2600 bootstrap/measured-operands.mjs --workspace-editor   # on --routed-text
node --max-old-space-size=2600 bootstrap/measured-operands.mjs --authority-editor   # on --authority-text
node --max-old-space-size=2600 bootstrap/measured-operands.mjs --observed-editor    # on --identity-observations
node --max-old-space-size=2200 tests/workspace-editor.mjs
```

The test takes about four minutes and runs four parts at once, about 1.5 GB each.

## Independent editor review on 9bea3a7a

Both engines rebuilt 8,332,767 bytes from the identity observations
image. SHA-256 was
`9bea3a7a8d4649511762bc1c4c8df4518e9d71463a8c33a17127897ba6fe9773`.
The independent inventory in `verifier/host-sites.mjs` recognizes 36 of
the 93 callbacks only on this image. The original group and all hashes
are retained. A one-byte change to the page restores the count to 93.

* 17 callbacks in `executeMachine`, `checkTransitions`, `deskStep`,
  `deskText`, `deskReport`, `deskWays`, `deskCall` and `deskRefusal`
  check the transition ABI or apply the supplied rules, templates,
  report projections and request names. Machine indexing and error
  codes implement the fixed interface. The model supplies the states,
  events, transitions and destination.
* 19 callbacks in `showWorkspaceGraph`, `drawMachine`, `machineField`,
  `deskLabel`, `deskShow`, `deskLayout`, `nextLabel`, `targetName`,
  `serviceField`, `selectedFields` and `showContract` render the model
  and read selections. They make no ledger or release calls.
* The 57 other callbacks remain in the application inventory, including
  compiler verification order, form dispatch, private storage, named
  instance operations and handoff. This review does not grant admission.

Run `node tests/editor-review.mjs` after building `--observed-editor`.
It changes each of eight transition results across two machines,
exercises missing selections and a prohibited host call, checks the
projected controls and verifies the count on changed and unchanged images.

The existing browser harness reads `build/bundle.json` for authoring.
From `build/dispatch-model` with Chromium available, use a disposable
working directory so that file stays untouched.

```sh
root="$PWD"
scratch=$(mktemp -d)
mkdir "$scratch/build"
ln -s "$root/build/observed-editor.json" "$scratch/build/bundle.json"
(cd "$scratch" && node "$root/tests/browser.mjs" --authoring --authority)
unlink "$scratch/build/bundle.json"
rmdir "$scratch/build" "$scratch"
```

Chromium previewed a projection, saved its private reference and
restored the identical report after reloading. A second projection
retained the original edit and changed the kernel from `02a77734` to
`5fa0e0ab`. The console requested one save and one open without a raw
checkpoint. The test used the fixture ledger, browser and worker in
one disposable workspace.

## Combined editor, directory and handoff review

Start from the authority text and identity observation builds, retaining
`build/routed-headers.json`, `build/authority-text.json` and
`build/observed-editor.json`. Run from `build/dispatch-model` with
Chromium available through `CHROMIUM`.

```sh
node --max-old-space-size=2450 bootstrap/measured-operands.mjs --directory-decisions
node --max-old-space-size=2450 bootstrap/measured-operands.mjs --directory-transaction
node --max-old-space-size=2450 bootstrap/measured-operands.mjs --transaction-editor
node tests/composed-review.mjs
node tests/editor-review.mjs --transaction-editor
node tests/custody-commit.mjs --transaction-editor
```

The review is tied to
`263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e`.
The comparison uses the complete enclosing declarations from
`9bea3a7a` for editor helpers and `d96a42f5` for earlier reviewed
functions. It checks each callback's digest, name, enclosing function
and category against that reference. The browser transaction handlers
`checkedGraphOperations` and `attachSuccessor`, the admission check
`admittedReceipt` and the identity controller
`runCrossOsUserInteropCheck` stay outside this comparison.

Both engines reproduced 8,342,671 bytes with 45,936 bytes remaining
before attaching evidence. Of 92 independently matched browser
callbacks, 36 came from the editor and 56 from the earlier review.
The edge inventory independently matched another 16. Moving any
one of those 108 callbacks out of its enclosing function failed review.

Chromium confirmed that the five storage adapters (26 callbacks)
preserve existing and legacy accounts through append, reload and
signing. Eight altered and six mismatched controllers were rejected.
Eight failed writes and two failed reads preserved the failure
boundary. Four device keys signed after reload.

The inventory accounts for 909 callbacks. There are 282 generic
callbacks and 627 application callbacks in 21 nonempty groups.
Changing one byte in the page withdraws all 134 classifications
above. The editor retains 57 application callbacks and handoff
retains 14. These counts describe this build only. They do not
establish a passing release declaration.

### Editor comparison on the directory and handoff build

Run `node tests/workspace-editor.mjs --transaction-editor` after
building directory-transaction and transaction-editor. The
[comparison](transaction-editor.json) pins 36d25810 and 263051a0.
The editor added 13,130 bytes, giving 8,342,671 before evidence.
Across 8,000 sessions, the comparison recorded 374 wording changes.
Every one of 322 rule checks affected a decision. The real preview
checked 81 state and event pairs in the generated kernel. Five
changed models failed with BAD_CONTROLLER_PROJECTION. Changing each
of the 43 controller functions separately also failed review.

With 263051a0 linked as build/bundle.json in a scratch directory,
`node "$root/tests/browser.mjs" --authoring --authority` previewed,
saved, restored after reload and previewed again in Chromium. The
kernel revision moved from 85b01332 to 67d049a4. Both guest engines
passed 86 stage checks each and refused the weakened handoff commit
during rebuild. These observations concern private authoring only.

## The order of work in the model (--editor-flows)

The review of 06738e0 listed what the editor's own code still decided:
the order of the release checks, the draft key, the stale workspace
check, when an edit clears its review, the order of the Testnet reads,
the two clicks of the handoff and the form of a revision ID. This step
moves those into `runtime.workspaceEditor.flows`. It installs on
e78f20a3 and changes nothing else.

| | |
|---|---|
| Image | `e74f6a43b5b8954b63e5af6eb864df5ebc02ffbd7b242de21b82ea29eb54c451` |
| Bytes | 8,336,618, which is 19,856 more. 51,989 are left before evidence |
| Rules | [models/editor-flows.json](../../build/dispatch-model/models/editor-flows.json) |
| Code | [src/editor-flows.js](../../build/dispatch-model/src/editor-flows.js) |

A flow is a list of rows. A row can hold `if`, `each`, `let`, `check`,
`do`, `as`, `caught`, `refuse` and `return`, in the order in which they
run. `by` and `of` run the flow that the clicked action names. A text
value is a path into the facts, `'` starts a plain text and `=` starts
JSON. `check` names one of the steps that the model already had.

Twelve functions are gone: `editTestnet`, `applyCommand`,
`inspectTestnet`, `prepareHandoff`, `saveRevision`, `openRevision`,
`previewRevision`, `readRegistry`, `pinWorkspace`, `savedDraft`,
`clearReview` and `deskCall`. `rebuildWorkspace`, `workspaceRequest`,
`draftRequest` and `editWorkspace` each start one flow.

### What was run

- 8,000 random sessions and 60 chosen ones on both consoles: the same
  requests, replies, stored values, page and messages. One session names
  a reason where the old code failed on a broken reply. The chosen ones
  cover a changed owner or head between two clicks, six malformed edit
  IDs, two malformed record IDs and a binary file where a page is due.
- Each of the 1,110 rules and values was changed on its own. Every
  change gave another result in some session.
- The compiler refused eight other rule sets. Changing any of the 38
  functions of the group fails the review.
- Both engines build the same bytes. All 15 script parts pass the
  staging check and 86 checks pass on each engine.
- The worker is byte for byte that of e78f20a3. The 431 reviews of the
  other functions stay. That of `deskCall` goes with the function.

Not run: Chromium, a live client, and the independent assembly of this
image.

### For the reviewer

I wrote these functions, so all 22 of their callbacks stay open:

- `deskRun`, `deskValue`, `deskPut` and `deskAct` (12) apply a flow. An
  unknown value or act stops the click.
- `rebuildWorkspace`, `workspaceRequest`, `draftRequest`,
  `editWorkspace` and `sendHandoff` (5) start a flow or pass values on.
- `lockEditor` and `showCommands` (5) bind the page. `showCommands`
  still decides that a command is offered only if the registry lists it.

32 callbacks with decisions are gone, so the group has 47 open where it
had 57. The other 25 fill the forms (`select*`, `listFields`,
`restoreMenus`) and start the compiler.

### Room

This image has room for it. The shared browser 51a56416 has 39,578
bytes left, and the earlier evidence took 29,121 of 41,440. The step
does not fit there until about 10,000 bytes are freed.

### Reproduce

```sh
node --max-old-space-size=3000 bootstrap/measured-operands.mjs --editor-flows
node tests/workspace-editor.mjs --editor-flows
node tests/editor-flows.mjs
node tests/stage.mjs --bundle build/editor-flows.json
```

### Independent Chromium review of the editor flows

Both engines reproduced `e74f6a43` from `e78f20a3`, with 8,336,618 output
bytes. Each accepted 15 script chunks and passed 86 staging checks. At the
merge of `9ce725f` with the stream and interaction work, 465 earlier site
reviews remained applicable. No new editor callback received approval.
The editor variant had 342 open callbacks, down from 352 on its parent.

Chromium 151.0.7922.34 submitted all 158 declared form bindings and 42
direct edits from the generated page. Removing the factorRecord binding
failed the comparison. The browser sent requests to the isolated harness,
which intercepted edits before compilation. The run checks the request
builder and controls. It cannot establish persistence or a hosted release.

From build/dispatch-model with CHROMIUM set to the executable, run the
editor build above and then

```sh
pin=e74f6a43b5b8954b63e5af6eb864df5ebc02ffbd7b242de21b82ea29eb54c451
edge=d57cb58f301e469e8c209655712b68208d2fb5c66a545ef0e3fea35c0695db90
for mode in bindings direct
do
  node --max-old-space-size=2950 tests/compiler-service-browser.mjs \
    "--$mode" --successor=build/editor-flows.json --image-pin="$pin" --edge-pin="$edge"
done
```

| Request sequence | SHA-256 |
| --- | --- |
| Bindings | `e67402765abbf3b86307282023afb443e459bc104c17a61f4857e447ae4176d7` |
| Direct edits | `c27ed7aca4e7ecca4d09aa5d1b64522c97c3e36fe1243ba4fcc2ef6fc415d412` |

The separate [stream build](stream-collection.md) still reproduced
`2a91b5da` from `51a56416` on both engines. All 8,000 differential cases
matched and the five superseded response controls passed. Both images
retained the same 511 approved sites and 365 open callbacks. The editor
and stream counts describe different variants and cannot be added.

## Choices, locks and places in the model

`--editor-policy` is an optional step on `e74f6a43`. It moves what the
[independent review](https://github.com/afflom/prism-console/pull/8#issuecomment-8004507098)
of the editor flows still found in code. `--combined-editor` is the same step
on the combined browser. Both have the same editor rules and functions.

| | `--editor-policy` | `--combined-editor` |
|---|---|---|
| Parent | `e74f6a43` | `72effce9` |
| Image | `a930909e2d1f5788843c1a937ffa62e47a8dea45720d527adbdc8fc5e105f246` | `6ac03e7025e4f0f271ccf3030e9ea71063a2ef21c1a4fde2ffc933766b90b1d1` |
| Bytes | 8,339,146, which is 2,528 more | 7,999,515, which is 2,528 more |
| Free | 49,461 | 389,092 |

`models/editor-policy.json` holds the additions and the flows that change.

| Review point | Now |
|---|---|
| 1. `showCommands` picks the offered commands, the default and the apply button | The `menu` flow. It and `apply` share the `commands` flow, so there is one rule for what is offered. The function is gone |
| 2. `lockEditor` decides what locks and what follows | The `locked` and `released` flows with `places.editor` and `places.locks`. The function is gone. A row can name a flow to run after its act, also when the act fails |
| 3. `deskAct` holds default places and the call method | `places.status`, `places.output` and `method`. No name is both a flow and an act, which `tests/editor-policy.mjs` checks |
| 4. `hex` holds the letter form of an edit ID, `selectedFields` a field | `spelled` takes the length and the allowed letters from the flow. The field is `places.fields` |
| 5. `deskPut` can write anywhere | It writes a plain fact, or one of the 11 fields in `writes`. It refuses anything else, `__proto__` and the four names that the interpreter sets |
| 6. The other five are adapters | Not changed |

These stay in the interpreter as fixed meaning: a list of rules in `if`
means any of them, `by` ends the flow with the first action that applies,
`each` runs the row for each item, `let` writes in order, `caught` and
`refuse` cover the act and its values, and `after` always runs. `key`,
`sha256`, `transition`, `linked` and `confirmed` call named functions with
their own reviews or rules.

### Checks

- `tests/workspace-editor.mjs --editor-policy` compares it with `e78f20a3`, from
  before the flows. All 8,000 random and 68 ordered sessions send, check, show
  and keep the same things. One broken reply gets another reason.
- Each of 1,177 changes of a rule or value gives another result in some session.
  The compiler refused all 8 other rule sets, and the review all 36 altered
  functions. Results are in `editor-policy.json`.
- `tests/editor-policy.mjs`: two functions gone, six changed. Every flow names
  known acts and operators, none is unused, and every write is listed.
- Both engines rebuilt both images. Each passed 15 script parts and 86 stage
  checks.

`deskShow` and `selectedFields` had a review. They changed, so their three
callbacks are open again. That leaves 326 open on `a930909e` and 337 on
`6ac03e70`, one more than on each parent, with 48 in this group. Someone
other than the author has to review them. I didn't run Chromium, the
independent assembly or a live client on these images.

### Editor comparison on the combined signing reader

The [comparison](reader-signing-editor.json) uses the emitted editor from
d8319ec2 and the same c1194cc9 reference used for the signing comparison.
Both images contain the same console UI model. Replay from build/dispatch-model
with combined-flows.json, reader-media.json, signing-flows.json and
reader-signing.json in build. The shell runs one editor batch at a time.

```sh
(
 set -eu
 scratch=$(mktemp -d)
 trap 'rm -rf -- "$scratch"' EXIT
 export ANSWERS="$scratch/answers"
 for i in 0 1 2 3
 do
   node tests/workspace-editor.mjs --reader-signing --part "$i" > "$scratch/$i"
 done
 node tests/workspace-editor.mjs --reader-signing --from "$scratch/0,$scratch/1,$scratch/2,$scratch/3"
 node tests/signing-flows.mjs --reader-signing
)
```

All 8,000 randomized sessions and 68 ordered sessions matched. Changing any
of the 1,177 modeled values or rules affected at least one session. Both
editors used a real candidate kernel to preview the same transition edit.
The compiler refused eight altered models and the verifier refused changes
to all 36 editor functions. The comparison uses controlled replies for the
session corpus. The preview and compiler controls use the actual kernel.

The independent review adds 32 sites on d8319ec2, the namespace-page child
d2edc577 and stage-plan child 1979e063. The four command wrappers pass arguments to named flows. Display
adapters consume the form, field, layout and menu definitions. The reader
guard ignores a stale selection. The handoff adapter copies the request to
the named destination. The queue model supplies the sort key and direction.
The display and sort checks compare the record and interface limits with
the edit schema, change each limit in memory, and exercise version and
log order in both directions. All 64 changes to the new site positions and
hashes failed. No declaration or served bytes changed.

Twelve sites stay open in this group. They cover the order of compile
feedback, form selection and input restrictions, edit conflict identity,
and the authorization and signing callbacks. The enclosing interpreter
does not inherit the reviews of its nested operations. On d8319ec2 the
local review now has 203 open sites across all groups. The stage change removed the prior
event transport approval and preserved the other 647 exact approvals. Run
`node tests/stage-commit.mjs --stage-plan` on that build to check the delta.
The publisher requires evidence of runtime completeness and graphical authoring.
