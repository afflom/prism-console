# Admission and release

Decides what may enter the ledger, and carries a release from draft to signature.

**Services.** `admission.*`, `delta.*`, `stage.*`, `release.*`, `ledger.*`, `statement.*`, `dsse.*`, `draft.*` and `standards.*`.

**Files.** The ranked rules are in `/artifacts/uorc-rule-table-v1.json`. In [`src/`](../../build/dispatch-model/src/):

- **Handoff and staging:** `release.js`, `chunks.js`, `handoff.rs`
- **Review queue:** `queue.js`, `scm-journey.js`, `collaborative-scm.js`
- **Checks before signing:** `release-review.mjs`, `mcp-release-review.mjs`

**Rule of thumb.** Preview, preparation, signing, submission and storage should all refuse the same input for the same reason. A rule that only one of them applies is a gap.

**Belongs elsewhere.** Evidence about a release comes from [Verification](verification.md). A candidate must not supply its own.

**Check it.** `tests/stage.mjs` runs on every pull request. `tests/admission-parity.mjs` compares the boundaries and `tests/staging-inventory.mjs` covers incomplete and reordered releases.
