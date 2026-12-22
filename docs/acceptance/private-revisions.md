# Recover private edits and compiler history from the publisher ledger

Make saved revisions, their ancestry and supporting files usable across browser, MCP and worker restarts.

## Acceptance scenarios

- Exercise preview_revision, save_revision, open_revision and build_revision from an actual account and client. Recover immutable references from a fresh sign-in and a replacement manager.
- Verify encrypted records, older unpinned parts, delayed indexing and retry without duplicate writes. Keep the draft secret out of prompts, model edits and receipts.
- Reject the wrong key, another account, stale base, changed part or substituted receipt. Reconstruct the private compiler lineage independently.

## Evidence for review

Provide redacted write and read receipts, before-and-after digests, restart results and concurrent retry counts.

## Starting points

- [src/draft.rs](../../build/dispatch-model/src/draft.rs)
- [tests/workspace-revision.mjs](../../build/dispatch-model/tests/workspace-revision.mjs)
- [tests/testnet-drafts.mjs](../../build/dispatch-model/tests/testnet-drafts.mjs)
- [verifier/workspace-lineage.mjs](../../build/dispatch-model/verifier/workspace-lineage.mjs)
- [verifier/private-part-read.mjs](../../build/dispatch-model/verifier/private-part-read.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
