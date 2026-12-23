# The rules of buttons, forms and row controls come from the model

The model already held the flows: which button starts which steps. The code that runs them still
decided when a step is allowed. It also held requests, limits, stored names and messages. They are now in
[one model](../../build/dispatch-model/models/interaction-rules.json), which the compiler projects
into the console.

| Image | SHA-256 | Bytes | Left |
|---|---|---|---|
| Before, [`--transaction-editor`](workspace-editor.md) | `263051a0…` | 8,342,671 | 45,936 |
| After, `--interaction-rules` | `9ad31f1b…` | 8,350,642 | **37,965** |

The step costs 7,971 bytes. The two evidence documents need about 29,100, so about 8,800 are left.

Files: [changes](../../build/dispatch-model/bootstrap/interaction-rules.mjs), each as old and new
code that must fit exactly once,
[check](../../build/dispatch-model/verifier/interaction-rules.mjs) and
[test](../../build/dispatch-model/tests/interaction-rules.mjs).

## What moved

- **`direct`**: the nine actions that need a direct click and an unlocked account.
- **`steps`**: 19 checks with their messages. They cover signing a proposal from the queue, preparing,
  comparing and submitting a statement, and revoking an assistant.
- **`transactions`, `queries`, `revocation`, `run`**: the requests, and which answer holds the receipt.
- **`limits`, `once`, `handoff`**: how deep a flow may go, which events run once at a time, and
  the one workspace action that a script may not start.
- **`profile`, `channels`, `preferences`, `caches`, `places`**: which fields, lists and stored
  names a flow may touch.
- **`failures`, `texts`, `favorites`**: where an error is shown, the messages, and the favorites list.

The compiler refuses any other rule set before it emits the console. No rule has an edit form yet.

## Proof

- **Same behavior:** 8,000 random sessions with all 163 controls of the console, 55 made-up flows
  for branches it never reaches, row controls, typed fields, private runs and revocations. Answers
  come late, broken or refused, and the page changes in between. Requests, page, messages, stored
  names and state equal those of `263051a0`.
- **Every rule matters, but one:** change any of the 181 rules and values, and some session differs.
  The exception is `is trusted true` in `prepared`. `prepare` checks the same click first. I kept it,
  because it guards the submit.
- **Changes are caught:** each of the 8 functions was changed in the library and in the served file
  together. The release review refused every one. Before, all 6 could change unnoticed.
- **The release still works:** both engines reproduce the image. It passes 86 staging checks per
  engine and #31's ownership checks (37 and 26).
- **Not run:** Chromium, a live Testnet, and #30's journey on this image. The journey passes in full on a
  private copy of the parent `263051a0`, on both engines, with the current test.

**Stricter in one way:** a statement is refused if the account has a private key but no public key.
The old code went on.

I dropped three rules that could never decide, because the next rule refuses a missing value too.

## For the reviewer

The group stays open. It had 50 callbacks and has 54, and all are pinned now. What is still code:

- `installInteractions`: the names a flow may use for services, views, values and effects, and what
  each effect does. An unknown name is refused. It reads the queue and the key **before** the first step.
- `bindRow`: runs the steps of a row control. A control with `consent` ignores a scripted click and
  a control that left the page.
- `updateStudioValue`: writes one typed field. **It refuses a changed operation and a number that
  JavaScript would round.**
- `revokeSelectedAssistant`: two ways, in the account or on the ledger. **The key is compared again
  before signing and before sending.**
- `runPrivateRow`, `renderSettingsFavorites`, `flowStep`, `flowText`: small adapters. **A step without
  rules fails.**

## Reproduce

From `build/dispatch-model`, with the parent built as in [workspace-editor](workspace-editor.md):

```sh
node --max-old-space-size=2600 bootstrap/measured-operands.mjs --interaction-rules
node tests/interaction-rules.mjs 8000 0/4 --rules
```

Run parts `0/4` to `3/4`, about a minute at once.

## Replaying the interaction review on the combined builds

The [independent source review](https://github.com/afflom/prism-console/pull/8#issuecomment-8000680437)
covers the interaction and editor models at 06738e0. On 23 December 2026
I compared the emitted code on 352aa7f3 and e78f20a3. The two model
digests, ordered lists of 54 interaction callbacks and 93 editor callbacks,
and the call that installs the event bindings matched across both images.

The [review inputs](interaction-images.tar.xz) contain the exact parent
and both generated images. They are disposable test data. The production
runtime, compiler and release process do not load this archive. It contains
no workspace ledger, browser profile or account keys.

From `build/dispatch-model`, extract the inputs if needed. The command
preserves existing files. The tests check each input against its pinned
SHA-256 before loading its controller.

```sh
mkdir -p build
tar -xJkf ../../docs/evidence/interaction-images.tar.xz -C build
node tests/interaction-rules.mjs 8000 --combined-paths
node tests/interaction-rules.mjs 8000 --issuer-transport
```

The archive SHA-256 is
`6c3c5b4f5d0e479f52d4aab3f263fa31c5c31266125e2bd1f06f71c77323a33c`.
To reproduce the archive with GNU tar and xz, start from independently
built images, outside the checkout's tracked evidence directory.

```sh
tar -C build --format=ustar --mtime=@0 --owner=0 --group=0 --numeric-owner --mode=644 -cf - transaction-editor.json combined-paths.json issuer-transport.json | xz --threads=1 --lzma2=preset=5,dict=16MiB -c > interaction-images.tar.xz
```

Both runs matched the parent in all 8,000 sessions. The runner uses
recording services and the original page fixture. It checks that the
emitted event bindings and operation templates still match that fixture.
The later handle normalizer reads setup.handle.prefixes. Treating setup
as a service in the initial trial caused 77 differences on profile saves.
Including the actual emitted setup data resolved them. The runner also
rejects mixed image options and a different build under the requested name.

These comparisons establish behavior for the exercised sessions. Service
implementations, consent and binding decisions still require independent
classification. The editor comparison checks the inventory only.

## Separating service, template and commit dispatch (`--interaction-dispatch`)

An optional successor from `e78f20a3` (`--issuer-transport`) separates service
policy lookup, operation-template selection and transaction prepare/submit
planning out of `installInteractions`, and moves the remaining hardcoded
dispatch policy into `runtime.interactionRules`. The common control and
`combined-assembly` base `e78f20a3` is unchanged.

| Image | SHA-256 | Bytes | Left |
|---|---|---:|---:|
| Parent, `--issuer-transport` | `e78f20a3…` | — | — |
| Successor, `--interaction-dispatch` | `bc231cc76dceaf6a84c3d0ce9962103de7544b70a3533fda628f0d3153128ede` | 8,320,861 | **67,746** |

`/manager-app.js` grows by 1,962 bytes; `/artifacts/edge-translator-shim.js`
is byte-identical to `e78f20a3`. Both native and portable engines rebuild the
exact same bytes.

- **Model digests (`models/interaction-dispatch.json` applied to `models/interaction-rules.json`):**
  canonical SHA-256 `1dfaaea5b8da3b183b0f2a700277ac75b707c3fee73f5ce603027fc0f846e328`,
  compiled BLAKE3 `b6f7505676653ccfe4a37ade0e68e57d6d141746564e1c3d378b26e78e7dc4c3`.
- **What moved:** `servicePolicies` (replacing `direct`, `queue` and
  `review.service`), `transactions.{delegation,delta}.{requireAuth,review,carry,context,envelope}`
  (replacing hardcoded `review.kind`/`review.context` commit branching),
  `template` (`input`, `empty`, `objectFields`, `replaceEmpty`,
  `replaceUnedited`), `prevent`, `selection`, `queries.evaluateResult`,
  `panel` (`toggleMode`, `expandedAttr`), `pressedAttr`, `focus.key`, and
  `profile.{normalizeField,defaultField}`.
- **Callback boundary (`roleLabel`):** `mixed` drops from `2` to `1` (`model`
  remains `84`; `59` library + `1` mixed = `60` pinned callbacks in
  `dispatchedHelpers`). `interactionSetters` (`@prism:stateWrites@`) is hoisted
  as pure model data, `installInteractions` and its listener are no longer
  mixed, and only `interactionSources` (`@prism:eventInputs@`) remains mixed.
  `selectOperationTemplate`, `runInteractionService`, `planInteractionPrepare`,
  `planInteractionSubmit` and `readInteractionReceipt` stay synchronous so the
  interpreter keeps the exact `await` microtask ordering of `e78f20a3`.

### Verification

- `node tests/interaction-rules.mjs 8000 --interaction-dispatch`: `8,000`
  sessions, `0` differences against `263051a0`.
- `node tests/interaction-rules.mjs 8000 --issuer-transport`: `8,000`
  sessions, `0` differences (common control preserved).
- `node tests/interaction-rules.mjs 8000 <0..3>/4 --interaction-dispatch --rules`:
  `0` differences on all 4 shards; `193/195` mutations to rules and values are
  caught. Two preserved redundancies remain silent:
  1. `steps.prepared.2` (`is trusted true` already checked by `prepare`).
  2. `template.replaceEmpty = empty` (preserved verbatim from `e78f20a3`: when
     `batch.length === 0`, `state._studioIdx=0; return [next]` and
     `state._studioIdx=batch.length; return [...batch, next]` are identical).
- `node tests/interaction-dispatch.mjs`: passes `reviewAdapters` and
  `runtimeReview` on both `e78f20a3` (`52` library, `2` mixed, `84` model) and
  `bc231cc7` (`59` library, `1` mixed, `84` model), plus `13` refusal controls
  covering tampered rules, compiler check, missing/repeated markers, missing
  projection, tampered hoisted helpers, and legacy/new mismatches.

### Reproduce

From `build/dispatch-model` with `build/issuer-transport.json` (`e78f20a3`)
extracted as above:

```sh
node --max-old-space-size=2600 bootstrap/measured-operands.mjs --interaction-dispatch
node tests/interaction-dispatch.mjs
node tests/interaction-rules.mjs 8000 --interaction-dispatch
node tests/interaction-rules.mjs 8000 0/4 --interaction-dispatch --rules
```

Run parts `0/4` to `3/4` for the full mutation check.
