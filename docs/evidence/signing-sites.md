# Review package for the signing group

`ensureLocalCustodyKey` has 90 callbacks in 35 functions. 34 of them apply
[`runtime.signingJourney`](signing-journey.md). The first one makes a new account key.
This page is for whoever reviews them independently. Nothing here is approved, and the
group stays in the application inventory.

The functions are the same, byte for byte, in `760e202a…` (`--peer-address`) and
`2fa6b525…` ([`--peer-text`](named-text-test.md)). [The JSON](signing-sites.json) has every
digest, place and remaining constant except zero, one, booleans, null and empty text.

The key function was not pinned before: a changed one passed `runtimeReview`. The
[verifier](../../build/dispatch-model/verifier/signing-journey.mjs) now pins it too.
[The test](../../build/dispatch-model/tests/release-sites.mjs) changes each of the 35
functions in the library and in the served file together, and all 35 are refused.

## Apply the model

| Function | What it does | What it still decides in code |
|---|---|---|
| `journeyIs`, `journeyStep` | Evaluate rules with the reviewed `handoffRule` | `!` means not. A step without rules fails |
| `journeyText` | Fills a text from the model | The marks for missing, empty and length |
| `journeyView`, `journeyStatus` | Draw model rows and messages as text, never as HTML | Four plain properties. Everything else is an attribute or a named control |
| `journeyAsk`, `journeyWrite` | Send a request from the model | How a request line becomes GraphQL. Only `causalConfirm` requests are tried again |
| `signedEnvelope`, `draftOptions`, `journeyOwner` | Build the envelope, the draft header and the account address | The account is the first three parts of the certificate's subject |

## Sign, approve and publish

| Function | What it does | What it still decides in code |
|---|---|---|
| `waitForCausalWrite` | Repeats a write the model says may be repeated | Waits double. `Retry-After` wins, up to the model's longest wait |
| `countersignParts` | Countersigns the parts of a release | The model's last parts go last. More at once after a success, half after a failure |
| `signAndPromoteProposal` | Approves, then promotes | **Order:** payloads, countersign, approval, queue read again, review checked again, promotion. An approved proposal skips the approval |
| `signReviewedRow` | Starts that from a row | Only a real click, and only if the row is unchanged after a fresh read |
| `signAndPublishPersonalDraft` | Publishes to the member's own namespace | **No visibility given means private, and private needs the draft key.** After publishing, a failed dismissal of the draft is only logged |
| `stageAsset`, `stageRelease` | Upload a rebuilt release in signed parts | Order: files, bundle, head. Each reply is compared with the local bytes |
| `signAndSubmitDraft` | Submits a draft | **Order of the checks.** A draft with only a model becomes one `create_prism` edit. A graph-only draft keeps the live version |

## Review queue and drafts

| Function | What it does | What it still decides in code |
|---|---|---|
| `changeKey`, `patchSeries`, `patchNumber` | Name an edit, a series of proposals and a place in it | Which fields make two edits the same |
| `reviewDecision` | Counts approvals and applies the model's rules | **One approver counts once. A missing or invalid quorum never promotes** |
| `changedTargets`, `reviewRebase` | Find conflicts between a draft and newer revisions, then ask | Every newer revision needs exactly one promoted proposal, or the draft is refused |
| `visibleProposals`, `reviewedProposal`, `proposalPage`, `queueControls` | Filter, sort and page the queue | An unknown filter or order becomes the model's default. Nothing can be signed if the list differs from the one shown |
| `cmpSemver` | Compares versions | **Three numbers only. `2.0.0-rc` counts as `2.0.0`** |
| `deriveDraftKey` | Derives the draft key from the account key | Null without an unlocked key. Callers then send no key |
| `dismissScmDraft`, `setScmNamespaceScope`, `refreshPersonalNamespacePrisms`, `refreshScmDrafts` | Lists and the switch between them | **Switches to personal if there are only personal drafts** |

## The key function

`ensureLocalCustodyKey` returns the stored key, or makes an Ed25519 key that cannot be
exported, stores it and selects it. It never overwrites a stored key. Two cases are worth
a decision. I ran both on the served code with a small stand-in for the browser's
storage. The released console has the same code, so this is not new.

1. **Storage refuses the write.** The function still returns the new key and shows nothing.
   The member can enroll a key that is gone after a reload.
2. **One read of the key list fails.** The list is then written again without the other
   keys. They stay in storage, but the console lists 2 of 4.

I left both as they are. Refusing the first case and rebuilding the list from storage in the
second would fix them.

## What is still unprotected in the other groups

I made the same change in every function of the 21 open groups on `760e202a…`. If the
review accepts it, nobody has pinned that function yet. Before this step, 83 of 210 passed.
[This test](../../build/dispatch-model/tests/unpinned-functions.mjs) prints the list.

| Group | Functions that pass when changed |
|---|---|
| `recordAccountAction` | 15 of 18 |
| `rebuildWorkspace` | 14 of 14 |
| `renderHome` | 9 of 9 |
| `APP_STREAM_TYPES` | 9 of 9 |
| `runCrossOsUserInteropCheck` | 8 of 18 |
| `roleLabel` | 6 of 6, and code outside functions |
| `browserSamples`, `renderBrowserSurface`, `serveGraphPreview` | 5 of 5 each |
| `loadPlatformData` | 3 of 3 |
| `execEffect`, `renderBootstrapAnchorHtml` | 1 of 1 each |
| `runKernelRequest` | 1 of 2 |
| `ensureLocalCustodyKey` | 1 of 35, closed here |

In `requireMatch`, `delegationResults`, `rekorPostJson`, `DELEGATION_LEDGER_SUFFIX`,
`PRIVATE_DIRECTORY`, `ISSUER` and `INTEROP`, every function is pinned.

## Check it

From `build/dispatch-model`, about a minute, with both images built:

```sh
node --max-old-space-size=2600 tests/release-sites.mjs --signing
```
