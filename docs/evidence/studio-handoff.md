# From a Studio form to a private release draft

Chromium ran the unbound reader and signing build with SHA-256
`d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0`.
A disposable maintainer used the emitted browser application and kernel
with an in-memory ledger. Requests stayed in the fixture. The kernel
accepted a form-generated change and saved a private draft in 27 encrypted
parts. The session made no proposal submission or deployment.

## Use the existing controls

1. In Studio, select `upsert_concern`. Enter the Prism, ID, pattern and
   summary using the generated fields. Select **Evaluate Delta**. Check
   that the change is admissible.
2. Expand **Advanced Raw JSON**. Select and copy the whole generated
   batch without editing the text.
3. In Compiler, open **Edit a private revision**. Paste the batch into
   **Graph operations**. Preview the compiler change and enter a summary.
4. Select **Review draft**. Check both the change and the operations.
   Changing the summary requires a new review. Confirm the unchanged
   review to save the private SCM draft.

The test starts with the raw view closed and the workspace batch empty.
It compares the generated operations with the pasted batch and both
review requests. Neither review wrote a ledger entry. A second click on
the unchanged revision saved the draft. Independent approval of the
successor and publisher admission are separate from this handoff.

## Reproduce

From `build/dispatch-model`, build the [combined signing and reader
image](signing-flows.md#combine-signing-with-the-media-reader), then run
`node tests/studio-workspace-handoff.mjs` in an environment with Chromium.
The test uses the browser clipboard inside the isolated browser context.
