# Drawer choices on the signing reader

From build/dispatch-model with build/reader-signing.json restored
from #27, use the existing stage-transition comparison image or build
it once. The second installer includes the transition fix. In a later
composition use installDrawerPolicy in place of installStageTransition
so the browsing compiler guard is set once.

```sh
node bootstrap/measured-operands.mjs --stage-transition
node bootstrap/measured-operands.mjs --drawer-policy
node tests/drawer-policy.mjs
node tests/drawer-inventory.mjs | cmp - ../../docs/evidence/drawer-inventory.json
node tests/browsing.mjs 8000 build/stage-transition.json build/drawer-policy.json
node tests/installed-intents.mjs --drawer-policy
node tests/stage-commit.mjs --drawer-policy
node --expose-gc tests/stage.mjs --bundle build/drawer-policy.json
```

Both engines emitted 8,071,939 bytes with SHA-256
`1be8a6bfeea5cac456e2edca5863bd49a5645881af068ce592e9cc433d731b06`.
The [policy](../../build/dispatch-model/models/drawer-policy.json)
selects unlock work, refresh and focus on opening, optional failure
notice, legacy import and copying, key derivation and failure handling,
duplicate selection, placement and missing results. The default keeps
the first existing pin state, the last incoming row and the built-in
apps first. The optional notice displays only configured text. A failed
key derivation can omit the key or propagate failure.

The adapters still require a valid signer for key derivation. Only the
namespace owner can inherit matching legacy pins. Lock invalidation
and rejection of stale credentials are mandatory. Replacing the key,
locking, or changing the subject while derivation was pending stopped
the old query. Starting with the delegate left the legacy list available
to its owner. Both variants preserved pins through delayed responses.

The 8,000 paired sessions agreed, including 19 failed drawer reads.
Chromium checked 163 listeners, 33 row controls, 95 omissions and 315
faults. Both engines passed 16 script chunks and 86 admission controls.
The [14 remaining renderHome sites](drawer-inventory.json) include six
unchanged bodies. All 14 await independent review. The 660 prior reviews
still match and 191 callbacks remain open. This is a local comparison.

Both engines rejected all five changes in
`node tests/stage-commit.mjs --drawer-policy --compiler`. These removed
the policy, reversed unlock order, disabled inheritance, propagated key
failure and changed duplicate selection. A fresh build matched byte for byte.
