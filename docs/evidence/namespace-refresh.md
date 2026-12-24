# Personal namespace refresh isolation

The release page can finish reading a namespace after another account has
taken over the drawer. On 51a56416 a stale page merge overwrote the current
drawer and cancelled a newer pending sync. The same page could issue a
query after losing ownership during key derivation, or post an error after
the user switched accounts. Keep that image and its uncorrected descendants
as historical comparisons.

From build/dispatch-model with shared-browser.json built, run

```sh
node --max-old-space-size=2850 bootstrap/measured-operands.mjs --namespace-refresh
node tests/namespace-refresh.mjs
node --expose-gc --max-old-space-size=2600 tests/stage.mjs --bundle build/namespace-refresh.json
```

Both engines built
`b0a69a79f0fc5998a3f37c23cb4cc299162c8c8ccca989fff1f8cc0a1c58c1fb`,
8,350,117 bytes with 38,490 free before evidence. Each passed 15 script
chunks and 86 frame, statement and model checks. The new refresh body is
bound to this image. Both directions of substitution are refused. The 528
existing site approvals match the parent. All 348 open callbacks remain open.

The page snapshots the signer, custody object and page request before
deriving a key. It checks all three before querying, after the reply and
on failure. The newest drawer request separately owns the merge. When only
the drawer was refreshed for the same account, the page can still display
its own response. A newer page request supersedes both projections.

Synthetic replies to the served functions reproduced the parent failure
in both completion orders for same-account and cross-account refreshes.
The correction kept the new drawer in all four cases. Other checks covered
late rejection, loss of ownership during derivation, lock, unissued key,
subject-only change, replacement custody for the same subject, two page
requests in either order and an active failure that must still be visible.
This step changes only the page refresh. Independent review and fresh
publisher and journey measurements remain outstanding.

## Model the namespace page on the combined signing reader

The optional child of d8319ec2 moves nine choices into
[the page policy](../../build/dispatch-model/models/namespace-page.json).
The page reads the existing collection's status and list IDs. The policy
chooses the preserve option, signed-out status, request, response field,
success message, validation step, row view, drawer merge and error message.
The adapter still checks the current request, key and signer before issuing
the read or applying any response. A policy cannot disable those checks.

From build/dispatch-model with reader-signing.json available, run

```sh
node bootstrap/measured-operands.mjs --namespace-page
node tests/namespace-page.mjs
node tests/namespace-page.mjs --compiler
node --expose-gc tests/stage.mjs --bundle build/namespace-page.json
node tests/installed-intents.mjs --namespace-page
```

Both engines built
`d2edc57747c3f2b7280328d5770925656a53f405f0f661f9fcb56e8fb3d72b88`,
8,067,333 bytes with 321,274 free. They each refused separate changes
to request, row validation and merge and passed 16 script chunks and 86
checks. Only the signing rules and refresh function changed among
top-level controller statements. The isolated adapter replay matched
seven page outcomes and 16 interrupted reads or failures. Each of nine
individual in-memory policy changes affected the observable result,
and the independent verifier refused all nine modified source models.
Chromium checked 163 listeners, 33 row controls and media ownership.
All 593 previous approvals matched. The four refresh sites remain among
258 open callbacks pending independent review. This variant is separate
from the enrollment decision.
