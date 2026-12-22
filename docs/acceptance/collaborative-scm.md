# Submit and review independent contributors’ patchsets in Prism (J-26)

Let one member submit an intended change for another to reproduce, review and revise through SCM. Preserve author identity and private working state.

## Acceptance scenarios

- Reopen a sealed draft, select the intended change for review and verify the reviewer can reproduce the shared content without the author’s private credentials.
- Exercise two authors, numbered patchsets, a changed parent, conflict resolution and rebase confirmation. Reject changed signing bytes or supersession of another author’s series.
- Verify submission readback before dismissal. Distinguish unique approvals from promotion, enforce quorum and blockers, and check queue refresh and pagination under concurrent changes.

## Evidence for review

Supply J-26 with redacted draft, patchset and queue receipts, two account perspectives, one clean rebase and one refused conflict.

## Starting points

- [src/scm-journey.js](../../build/dispatch-model/src/scm-journey.js)
- [src/queue.js](../../build/dispatch-model/src/queue.js)
- [tests/queue.mjs](../../build/dispatch-model/tests/queue.mjs)
- [tests/proposal-review.mjs](../../build/dispatch-model/tests/proposal-review.mjs)
- [tests/handoff.mjs](../../build/dispatch-model/tests/handoff.mjs)
- [Bootstrap requirements](../../BOOTSTRAP.md#work-required-to-complete-the-goal)
- [Original audit](../Prism-Console-Audit-1.51.0.md)
