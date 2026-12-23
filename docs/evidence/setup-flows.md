# Account setup, enrolment and the identity check in the model

`--setup-flows` is an optional step on `--reader-signing`. It moves the decisions
that the [boundary review](account-setup-review.md) kept open in the
`runCrossOsUserInteropCheck` group (30 callbacks) into `runtime.accountSetup`.
The editor's and signing's interpreter runs them. `d8319ec2` is not changed.

| | |
|---|---|
| Parent | `d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0` |
| Image | `fe4c0693b976c58f4e1da2e65b307e7016ecd2c7c903a7565c61a15719cdfa0d` |
| Bytes | 8,089,156, which is 22,335 more. 299,451 are free |
| Run | `node bootstrap/measured-operands.mjs --setup-flows` |

## Where the decisions are now

| Review point | Now, in `models/setup-flows.json` |
|---|---|
| Interop check: query order, fallbacks, nonce and digest, report | `interop` and `exchange` flows |
| `identityReceipt`: order of the envelope and statement checks | The last value of `exchange`. The function is gone |
| Progress: tab selector, version count, pill and checklist | `progress.tabs`, `values.progress` |
| Progress receipt: what is kept and when | `values.receipt` with `rules.progress` |
| Handle check | `checkHandle` |
| Reading the account back: stale replies, profile fallbacks, which page is redrawn | `readAccount`, `readFailed`, `refresh` |
| Enrolment: key reuse or creation, statement, signature, storage | `enroll`, `keys` |
| Sign-in nonce | `linkNonce` |
| Signed account update and its repeated session checks | `update` |
| Linking by token or contact, e-mail form, duplicates | `link`, `linkProven`, `linkContact` |
| Skipping a step | `skip` |

A flow may write only the ten `state` fields in `writes`. Enrolment sends the
same requests in the same order as before.

`deskRun` chooses the setup checks for the setup rules. `deskValue` and `deskAct`
pass unknown names to `setupValue` and `setupAct`, which hold what only this group
uses. Every callback inside those three functions is unchanged, so their reviews
stay. Only the review of `deskRun` itself is open again.

## Checks

- `tests/account-setup.mjs --flows`: 12,000 random sessions with faults and account
  changes in between send, store, show and refuse the same things. 56 end in
  other words: an updated account that comes back without a profile stopped the
  old page with an engine error, and is now refused as "Account update receipt
  mismatch."
- `tests/identity-exchange-review.mjs --parent`: 6,000 answers get the verdict that
  the independent conditions in that test expect. 3,000 of them, also with failed
  queries, send the same requests and give the same report as the parent. The
  other half of the test, on the worker, is unchanged.
- `node tests/account-setup.mjs 3000 --flows --rules` changes each of 778 rules and
  values. 12 have no effect. Two repeat another check. The others are a missing
  value that reads the same as another missing one, an owner that is passed with
  an empty answer, or the fallback for a link without an issuer or address. Of 293
  changes to the identity flows, one has no effect, for the same reason.
- `tests/signing-journey.mjs --setup-flows` and `tests/workspace-editor.mjs
  --setup-flows`: signing (8,820 cases) and the editor (8,068 sessions) give the
  same results on this image as before it.
- `tests/setup-flows.mjs`: only the listed functions and rules differ. Every name in
  the three plans is known, none is unused, and every write is listed. The review
  refuses each of the 15 functions when altered, and the compiler refuses other
  rules on both engines.
- Both engines rebuilt the same image. The portable stage check passed 16 script
  parts and 86 admission checks.

## What is still open

This group goes from 30 open callbacks to 21, and 12 of those are functions of
one line or the interpreter's two new parts. `renderAccountProgress` keeps five,
which only draw what `values.progress` returns. With `deskRun`, this image has
eight fewer open callbacks than its parent: 195 against 203.

Someone other than the author has to review these. I didn't run Chromium, a real
enrolment, the independent assembly or a live client on this image.

*Update:* An independent review bound 18 of the 22 open setup callbacks
(`deskRun`, 8 one-line adapters, `accountProgressReceipt`, 5
`renderAccountProgress` callbacks, 2 `setupValue` callbacks and `putMeta`) on
both `fe4c0693` and `3eb80adf` via `tests/setup-adapters.mjs` (36 digest and
location controls per image, 72 total). `setupValue`, `setupAct` and `gather`'s
two callbacks remain open as policy choices, leaving 169 open on `fe4c0693`
(after `1a676a4`'s stream-lineage review) and 127 open on `3eb80adf`. See
[enrollment composition](enrollment-composition.md#independent-review-of-18-setup-callbacks).
