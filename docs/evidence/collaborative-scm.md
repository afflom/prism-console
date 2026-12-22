# J-26 collaborative SCM review

[Redacted queue receipts](scm-collaboration.json) use two independent Chromium contexts, non-exportable Ed25519 keys and a local ledger fixture. This trial exercised the rebuilt contributor installation. No promotion reached a publisher.

The first author reopens a sealed draft and selects its card. A different maintainer cannot list that draft. Changing the prepared signing bytes produces no submission. After a valid signature, the second maintainer reproduces the candidate revision and release digest from public operations and the ledger statement, without the original draft key.

The queue now groups a series by proposer, target version and the primary operation's kind, Prism and payload ID. The two authors submit to the same target. The first author's revision becomes patchset 2. The second author's patchset 1 remains eligible. The UI exposes each patchset's operations, parent, candidate revision and release digest.

The parent-change test supplies a fixture promotion history. Cancelling a clean rebase preserves the original draft. Confirming it signs against the new parent. An overlapping operation is refused and the author submits a resolved draft against the current revision. Missing or cyclic history fails closed. Hiding the submitted row prevents the draft tombstone.

The installed policy retains the existing single-approval threshold. A two-vote control checks duplicate identities and a blocker. An approval alone never counts as promotion. The browser fetches the current parent, operations, approval state and blockers again before signing promotion. Fixture rows force a second page and a concurrent insert. The Studio run also checks changed signing inputs, a hidden queue selection, delayed approval indexing and an intercepted deployment. Both staging engines passed 86 checks.

Run in build/dispatch-model after the contributor install.

```sh
export CHROMIUM=/usr/bin/chromium
node bootstrap/collaborative-scm.mjs
node tests/collaborative-scm.mjs
node tests/studio.mjs --collaborative-scm
node --expose-gc --max-old-space-size=1900 tests/stage.mjs --bundle build/collaborative-scm.json
```
