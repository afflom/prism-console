# Make release preparation and signing decisions editable and verifiable

Generate the release and review workflow from high-level rules. Keep signing authority with the account that approves the exact statement.

## Acceptance scenarios

- Generate proposal fields, subject selection, version checks, staging decisions and telemetry handling for Studio, SCM and MCP from the same definitions.
- Compare the complete statement and signing bytes against the reviewed operations, parent, candidate, version and artifacts immediately before signature.
- Refuse edits after preview, changed subjects, stale parents, altered payloads and a graph-only proposal presented as a kernel upgrade.

## Evidence for review

Attach redacted positive and rejected statement comparisons for all three entry points.

## Starting points

- [bootstrap/proposal-review.mjs](../../build/dispatch-model/bootstrap/proposal-review.mjs)
- [src/release.js](../../build/dispatch-model/src/release.js)
- [verifier/release-statements.mjs](../../build/dispatch-model/verifier/release-statements.mjs)
- [tests/proposal-review.mjs](../../build/dispatch-model/tests/proposal-review.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
