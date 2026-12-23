# Review package for three release groups

The [independent review](https://github.com/afflom/prism-console/pull/8#issuecomment-7983254588)
covers the 53 console callbacks in 18 functions that interpret the 42
[handoff steps](handoff-review.md) and implement their protocol operations.
The inventory counts them under `generic-interpreter` only for the two
complete distributions named in [release-sites.json](release-sites.json).
The test changes a byte outside those functions in each distribution
and checks that all 53 callbacks return to the application inventory.

The two [edge groups](release-selection.md) retain their 28 callbacks in
the application inventory. The full set of three groups remains unapproved.
The release decision still requires the [runtime checks](runtime-admission.md).

The functions are the same, byte for byte, in `1b420669` and `823780b8`, so one review can
cover both images. The JSON gives each function's digest, each callback's digest and place,
and every constant left in the function except zero, one, booleans, null and empty text.

## Edge translator

| Function | What it does | What it still decides in code |
|---|---|---|
| `rekorPostJson` | Posts JSON to the ledger, using the model's address, tries, timeout and retry statuses | An empty list, or the caller's value, when every try fails |
| `rekorFetchSortedEntries` | Reads all records for a tag in the model's batch size | Newest first, by log index. A batch that fails is left out without a sign |
| `verifyRekorEnvelope` | Checks the Ed25519 signature on one record and returns its statement | Reads the first signature only. Takes the last 32 bytes of the key block as the key. Asks for certificates only if the caller allows it and the key is unknown |
| `decodeKernelBundle` | Checks the kernel digest and turns a bundle into assets | Refuses a kernel whose digest differs from the wanted one or from its manifest |
| `verifyAndDecodeKernelEntry` | Checks one release record and decodes it | Accepts packed and plain bundles |
| `versionAllows` | Compares two versions by the model's rule for each part | A version is whole numbers with as many parts as the rule |
| `firstVerified` | Returns the first record that passes | A record that throws is skipped |
| `resolveDelegatedOperatorKeys` | Applies grants and revocations to the operator list | Oldest first, so the newest wins. No maintainer keys means no operators. Works with the records it got |
| `resolveEdgeKernel` | Tries the model's sources in order and keeps the result | Certificates count only when DNS lists no keys. A failed refresh keeps the old release |
| `resolveChunkedAsset` | Joins an asset from signed parts | Every part and the whole must match their digests. Keeps 32 assets in memory |

The [comparison](release-selection-native.json) with the old translator covers these choices
on 3,000 ledgers.

## Console

| Function | What it does | What it still decides in code |
|---|---|---|
| `requireMatch` | Throws the given message when a test fails | Nothing |
| `isReceipt` | Tests a record id against the model's length | Lowercase hexadecimal only |
| `handoffRule` | Evaluates one rule from the model | The meaning of the eight test words. An unknown word, a missing value or an extra word fails |
| `reviewStep` | Runs all rules of one step | A step with no rules fails |
| `measured` | Size and digest of some bytes | Nothing |
| `checkPrivatePlan` | Collects the facts of a private upload plan and runs seven steps on them | Which facts each step sees. Integer and text fields must have their declared type |
| `joinBytes`, `sameBytes` | Join and compare bytes | Nothing |
| `resumePins` | Reads the recovery text | One id, then record ids, split at `@`. Only the last one may be unknown |
| `saveHandoff` | Uploads each part, then finishes the draft | Order: every part, then the draft. Writes the recovery text before and after each part |
| `loadHandoffFile` | Reads one encrypted file back, part by part | Runs the checks before using any bytes |
| `reviewHandoff` | Rebuilds the release from its recorded edits and compares every file | Order of the steps. Each file except the revision is compared with the rebuilt one |
| `displayHandoff` | Shows the result of that review | Shows ready only if `releaseReady` is true |
| `coversStandards` | Tests that every standard has exactly one passing result | No repeated or empty id, and equal counts |
| `checkedGraphOperations` | Runs the Testnet check and adds its signal to the edits | Which facts each step sees. The inputs are copied first, so a later change cannot pass |
| `preparedStatement` | Rebuilds the bytes to sign and compares them with the server's | The DSSE v1 layout |
| `checkedReviewStatement` | Rebuilds the expected statement and compares it | Nothing beyond the model's fields |
| `stageParts` | Splits a file at the model's boundaries | The meaning of the three boundary words. An unknown word fails |

The comparison with the old code is in [handoff-review](handoff-review.md).

## Original review questions

1. Is any entry in the last column a policy that should be editable in the model?
2. Do the constants in the JSON hold a rule that the tables above leave out?
3. If one batch of the delegation ledger can't be read, its records are missing and nothing
   says so. If they held a revocation, the revoked operator counts until the next refresh.
   Such an operator can still only raise the last number of the newest maintainer version.
   The old code did the same, and the comparison kept it. Should an incomplete read of
   this ledger give no operators instead?

## Check it

From `build/dispatch-model`, with both images built as in
[measured-profile](measured-profile.md) and [shared-lookups](shared-lookups.md#the-wide-pass):

```sh
node --max-old-space-size=2600 tests/release-sites.mjs
```

It rebuilds the list from both images and compares it with the JSON. It also changes each
of the 28 functions, in the library and in the served file together. The pinned digests
refuse all 28.
