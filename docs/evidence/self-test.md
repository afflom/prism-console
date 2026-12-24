# The self-test, setup requests and the spare custody key in the model

`--self-test` is an optional step on `--shared-exchange` (`a33da371`), which is
not changed. It moves 14 callbacks that earlier reviews kept open: 9 in
[`browserSamples`](probe-helpers-review.md), 4 in
[account setup](enrollment-composition.md) and the `()=>null` on
`deriveDraftKey`.

| | |
|---|---|
| Parent | `a33da371a5eedf90037141f81d626571573e488fa0d9d70fe9628ecce285f457` |
| Image | `5b8c4f710d4e08c72692f279a9076a1184c3bdcd9b69f24d10515943ad8734ff` |
| Bytes | 8,219,711, which is 10,306 more. 168,896 are free |
| Run | `node bootstrap/measured-operands.mjs --self-test` |

## Where the decisions are now

| Kept open | Now, in `models/self-test.json` |
|---|---|
| `runInPrismTestnet` | flows `run`, `report`, `measure`, `sample`, `journey`, `stopped` |
| `intentFaults`, `applyIntentFaults` | flows `intents`, `purpose`, `action`, `control`, `refute` |
| `trial`, `stream`, `compile`, `peer`, `open`, `form` | a flow each. A port names it with `flow` |
| Failed requests that count as no answer (`gather`) | `spare` of each request |
| What a new account signs (`signNew`) | the `enroll` flow |
| Which views are drawn after a read or an update (`render`) | the `readAccount` and `update` flows |
| Where setup may write (`putMeta`, `keep`) | `stores`, by name. Another name is refused |
| How a challenge and a signature are spelled (`coded`) | `codes` and the rule `coded` |
| A custody key that can't be derived | `signing.personal.noKey` |

`intentFaults`, `applyIntentFaults` and `setupEnvelope` are gone. `deskRun`,
`deskValue` and `deskAct` are not changed.

## Checks on the image

- `tests/browser-probes.mjs`: 12,000 sessions send, show, store and return the
  same as `a33da371`. New ones have a source that doesn't exist, a Prism without
  a contract and a row action without a control. 514 of 517 changed values are
  noticed. Two are the empty names of steps that keep no value. The third starts
  a list of values that is empty either way.
- `tests/account-setup.mjs --flows`: 12,000 sessions are the same. Its signer now
  refuses a missing key, as a browser does.
- `tests/identity-exchange-review.mjs --parent`: 1,500 requests and reports are
  the same. 313 of 318 changed values are noticed. Four are `null` against
  nothing for a request that failed, which the next step reads the same way. The
  fifth is the `accountOk` that was silent before.
- `tests/self-test.mjs`: only the listed functions and three rule sets differ,
  every act and value is used, and every write is listed. 40,000 codes are judged
  as the round trip judged them. Six altered functions and nine other rule sets
  are refused, on both engines. 749 of 769 approvals stay; the other 20 belong to
  functions that are gone or new.
- Both engines built the same image and passed 17 script chunks and 86 checks.

One case differs. A challenge or signature of the right length with a character
that base64 doesn't have used to stop the exchange with the browser's own error.
Now it is refused as unverified. The report is the same.

## What is still open

27 callbacks, against 29 on the parent. 15 are in `roleLabel`, which someone else
has. These 12 need a review by someone other than the author:

- `browserSamples`: `flow`, `setupPlace`, `probeValue`, `probeAct`,
  `runInPrismTestnet`
- `runCrossOsUserInteropCheck`: `setupValue`, `setupAct`, the two callbacks of
  `gather` and the one of `putMeta`
- `ensureLocalCustodyKey`: `refreshPersonalNamespacePrisms` (one change, `noKey`)
  and that callback

I didn't run Chromium, the independent assembly or a live client on this image.
