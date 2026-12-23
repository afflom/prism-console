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
